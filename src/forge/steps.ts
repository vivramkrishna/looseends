// Client-driven step runner (plan §11.1): the UI calls scan.step in a loop; each call runs jobs for
// at most 12 s and saves progress, so a closed tab resumes where it stopped.
import type { AccessFacts, Activity, Coverage, OrgSnapshot, Person } from '../shared/types';
import {
  collectApprovals, collectBoards, collectComponents, collectDashboards, collectFilters, collectGadgets, collectIssues, collectJqlRefs,
  collectPermissionGrants, collectProjects, collectSchemes, collectRoles, collectUserFields,
} from './collectors/jira';
import { collectAssets } from './collectors/assets';
import { collectBoardsAndDatabases, collectGraph, collectPageCandidates, collectPages, collectSpaces, collectTasks } from './collectors/confluence';
import { collectActivity, collectLeaver, collectPeople } from './collectors/people';
import { type Collector, type CollectCtx, mergeCoverage } from './collectors/types';
import { HttpError } from './http';
import type { JobRow, Repo } from './store/repo';

/**
 * Order matters: graph and Confluence jobs read the leaver job's `confluence` flag, J4 and J5 read J1 (J4 also J3), J11 reads
 * J7/J8/J9, C1 reads its candidates and the graph, C4 reads C1, people reads everything, activity reads people.
 */
export const SCAN_JOBS: ReadonlyArray<readonly [string, Collector, string]> = [
  ['leaver', collectLeaver, 'person and site'],
  ['graph', collectGraph, 'Teamwork Graph'],
  ['J1', collectFilters, 'filters'],
  ['J3', collectDashboards, 'dashboards'],
  ['J4', collectGadgets, 'dashboard gadgets'],
  ['J7', collectProjects, 'project leads'],
  ['J8', collectComponents, 'component leads'],
  ['J9', collectIssues, 'open work items'],
  ['J5', collectBoards, 'boards'],
  ['J11', collectRoles, 'project roles'],
  ['J10', collectUserFields, 'user fields on open work'],
  ['J14', collectApprovals, 'pending approvals'],
  ['J13', collectJqlRefs, 'filters naming the person, subscriptions'],
  ['J12', collectPermissionGrants, 'permission grants'],
  ['J16', collectSchemes, 'notification and security schemes'],
  ['C1cand', collectPageCandidates, 'pages to check'],
  ['C1', collectPages, 'pages: owners, restrictions, authors'],
  ['C4', collectSpaces, 'space administrators'],
  ['C7', collectTasks, 'Confluence tasks'],
  ['C9', collectBoardsAndDatabases, 'whiteboards and databases'],
  ['X3', collectAssets, 'Assets objects'],
  ['people', collectPeople, 'people'],
  ['activity', collectActivity, 'recent activity'],
];

export const STEP_BUDGET_MS = 12_000;
const STALE_RUNNING_MS = 60 * 60 * 1000;
const MAX_ATTEMPTS = 3;

export function scanJobs(caseId: string, nowIso: string): JobRow[] {
  return SCAN_JOBS.map(([kind], i) => ({ id: kind, caseId, kind, ord: i, state: 'pending', attempts: 0, updatedAt: nowIso }));
}

export interface JobProgress { kind: string; label: string; state: JobRow['state']; coverage?: Coverage }
export interface StepResult { done: boolean; progress: JobProgress[] }

async function applyOutput(repo: Repo, caseId: string, out: Awaited<ReturnType<Collector>>) {
  if (out.objects?.length) await repo.putObjects(caseId, out.objects);
  for (const [k, v] of Object.entries(out.meta ?? {})) await repo.putMeta(caseId, k, v);
  for (const d of out.coverage ?? []) {
    const key = `cov:${d.surface}`;
    await repo.putMeta(caseId, key, mergeCoverage(await repo.getMeta<Coverage>(caseId, key), d));
  }
}

function failureCoverage(kind: string, e: unknown): Coverage | undefined {
  const surface = (kind === 'C1cand' ? 'C1' : kind) as Coverage['surface'];
  if (!/^([JC]\d+|X3)$/.test(surface)) return undefined;
  if (e instanceof HttpError && e.denied) return { surface, status: 'denied', found: 0, scanned: 0, source: 'REST', reason: `you don't have permission to read this (${e.status})` };
  return { surface, status: 'failed', found: 0, scanned: 0, source: 'REST', reason: e instanceof HttpError ? `Jira answered ${e.status}` : 'unexpected error' };
}

export async function progressOf(repo: Repo, caseId: string): Promise<JobProgress[]> {
  const labels = new Map(SCAN_JOBS.map(([k, , l]) => [k, l]));
  const cov = new Map((await repo.listMeta(caseId, 'cov:')).map((m) => [m.k.slice(4), m.value as Coverage]));
  return (await repo.listJobs(caseId)).map((j) => {
    const pr: JobProgress = { kind: j.kind, label: labels.get(j.kind) ?? j.kind, state: j.state };
    const c = cov.get(j.kind);
    if (c) pr.coverage = c;
    return pr;
  });
}

export async function runScanStep(
  ctx: CollectCtx, opts: { budgetMs?: number; now?: () => number; log?: (m: string) => void } = {},
): Promise<StepResult> {
  const now = opts.now ?? Date.now;
  const start = now();
  const budget = opts.budgetMs ?? STEP_BUDGET_MS;
  const collectors = new Map(SCAN_JOBS.map(([k, c]) => [k, c]));
  const { repo, caseId } = ctx;
  ctx = { ...ctx };
  let ran = 0; // every step makes progress: the budget is checked only after the first job

  for (;;) {
    const jobs = await repo.listJobs(caseId);
    for (const j of jobs) {
      if (j.state === 'running' && now() - Date.parse(j.updatedAt) > STALE_RUNNING_MS) await repo.updateJob({ ...j, state: 'pending' });
    }
    const job = jobs.find((j) => j.state === 'pending' || j.state === 'running');
    if (!job) return { done: true, progress: await progressOf(repo, caseId) };
    if (ran > 0 && now() - start > budget) return { done: false, progress: await progressOf(repo, caseId) };
    ran += 1;

    const siteUrl = await repo.getMeta<string>(caseId, 'siteUrl'); // from serverInfo; the resolver context may not have it
    if (siteUrl) ctx = { ...ctx, siteUrl };
    const collector = collectors.get(job.kind);
    if (!collector) {
      await repo.updateJob({ ...job, state: 'failed', updatedAt: new Date(now()).toISOString() });
      continue;
    }
    await repo.updateJob({ ...job, state: 'running', updatedAt: new Date(now()).toISOString() });
    try {
      const out = await collector(ctx, job.cursor);
      await applyOutput(repo, caseId, out);
      const nextJob: JobRow = { ...job, state: out.next === undefined ? 'done' : 'pending', attempts: 0, updatedAt: new Date(now()).toISOString() };
      if (out.next === undefined) delete nextJob.cursor; else nextJob.cursor = out.next;
      await repo.updateJob(nextJob);
    } catch (e) {
      opts.log?.(`scan job ${job.kind} failed: ${e instanceof Error ? e.message : String(e)}`);
      const attempts = job.attempts + 1;
      const final = (e instanceof HttpError && (e.denied || e.status === 400)) || attempts >= MAX_ATTEMPTS;
      await repo.updateJob({ ...job, state: final ? 'failed' : 'pending', attempts, updatedAt: new Date(now()).toISOString() });
      if (final) {
        const cov = failureCoverage(job.kind, e);
        if (cov) await repo.putMeta(caseId, `cov:${cov.surface}`, cov);
        if (job.kind === 'leaver') throw e; // nothing else makes sense without the person
      }
    }
  }
}

/** Rebuild the OrgSnapshot from stored rows. */
export async function loadSnapshot(repo: Repo, caseId: string): Promise<OrgSnapshot | undefined> {
  const leaver = await repo.getMeta<Person>(caseId, 'leaver');
  if (!leaver) return undefined;
  const meta = await repo.listMeta(caseId, '');
  const get = (k: string) => meta.find((m) => m.k === k)?.value;
  const people: Record<string, Person> = { ...(get('people') as Record<string, Person> | undefined), [leaver.accountId]: leaver };
  const activity: Record<string, Activity> = {};
  const access: Record<string, AccessFacts> = {};
  const projectMembers: Record<string, string[]> = {};
  const coverage: Coverage[] = [];
  for (const m of meta) {
    if (m.k.startsWith('act:')) activity[m.k.slice(4)] = m.value as Activity;
    else if (m.k.startsWith('access:')) access[m.k.slice(7)] = m.value as AccessFacts;
    else if (m.k.startsWith('members:')) projectMembers[m.k.slice(8)] = m.value as string[];
    else if (m.k.startsWith('cov:')) coverage.push(m.value as Coverage);
  }
  const snap: OrgSnapshot = {
    takenAt: (get('takenAt') as string | undefined) ?? new Date().toISOString(),
    siteUrl: (get('siteUrl') as string | undefined) ?? '',
    leaver,
    people,
    objects: await repo.listObjects(caseId),
    activity,
    access,
    projectMembers,
    coverage: coverage.sort((a, b) => (a.surface < b.surface ? -1 : 1)),
  };
  const automation = get('automation');
  if (automation) snap.automation = automation as NonNullable<OrgSnapshot['automation']>;
  return snap;
}
