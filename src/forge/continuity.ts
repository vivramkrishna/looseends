// Team continuity map (plan §4.1 P2 #4): for the people around one project, "if any one of them left
// tomorrow, what would break?". Each person gets an in-memory scan (nothing stored per person, no case
// created, nothing written); only the counts and the top items are kept. One person per call.
import { BLOCKING_MODES } from '../engine/util';
import type { BreakMode } from '../shared/types';
import { type Http, HttpError, p } from './http';
import { caseService } from './service';
import { memoryRepo } from './store/memory';
import type { Repo } from './store/repo';
import type { GraphClient } from './twg/client';

export const CONTINUITY_KEY = 'continuity';
export const CONTINUITY_CAPS = { people: 25, openIssues: 100 } as const;

export interface PersonImpact {
  accountId: string;
  name: string;
  total: number;
  critical: number;
  /** Findings that break, lock, go dark or misroute. */
  blocking: number;
  byMode: Partial<Record<BreakMode, number>>;
  top: Array<{ title: string; url: string; mode: BreakMode; severity: number }>;
  /** The scan hit its time limit: counts are a lower bound. */
  partial: boolean;
  error?: string;
}

export interface ContinuityState {
  projectKey: string;
  startedAt: string;
  by: string;
  people: Array<{ accountId: string; name: string; why: string[] }>;
  results: Record<string, PersonImpact>;
  done: boolean;
}

interface ApiUser { accountId?: string; displayName?: string; active?: boolean; accountType?: string }

/** The project's lead, its role members and the assignees of its open work (human, active, capped). */
export async function projectPeople(http: Http, projectKey: string): Promise<ContinuityState['people']> {
  const people = new Map<string, { accountId: string; name: string; why: Set<string> }>();
  const add = (u: ApiUser | undefined, why: string) => {
    if (!u?.accountId || u.active === false || (u.accountType && u.accountType !== 'atlassian')) return;
    const e = people.get(u.accountId) ?? { accountId: u.accountId, name: u.displayName ?? 'Unknown user', why: new Set<string>() };
    e.why.add(why);
    people.set(u.accountId, e);
  };
  let pr: { lead?: ApiUser; roles?: Record<string, string> };
  try {
    pr = await http.json('jira', 'GET', p`/rest/api/3/project/${projectKey}?expand=lead`);
  } catch (e) {
    if (e instanceof HttpError && (e.missing || e.denied)) throw new Error(`No project ${projectKey} that you can see.`);
    throw e;
  }
  add(pr.lead, 'project lead');
  for (const [role, url] of Object.entries(pr.roles ?? {})) {
    if (/addons/i.test(role)) continue; // apps' own access role
    const id = url.split('/').pop();
    if (!id || !/^\d+$/.test(id)) continue;
    const r = await http.json<{ actors?: Array<{ type?: string; actorUser?: { accountId?: string }; displayName?: string }> }>('jira', 'GET', p`/rest/api/3/project/${projectKey}/role/${id}`);
    for (const a of r.actors ?? []) if (a.type === 'atlassian-user-role-actor') add({ accountId: a.actorUser?.accountId, displayName: a.displayName }, `${role} role`);
  }
  const open = await http.json<{ issues?: Array<{ fields?: { assignee?: ApiUser | null } }> }>('jira', 'POST', '/rest/api/3/search/jql', {
    jql: `project = "${projectKey.replace(/"/g, '')}" AND statusCategory != Done AND assignee is not EMPTY`, fields: ['assignee'], maxResults: CONTINUITY_CAPS.openIssues,
  });
  for (const i of open.issues ?? []) add(i.fields?.assignee ?? undefined, 'has open work');
  // Role actors carry no account type: keep only active people (apps and customers out), with their names.
  const ids = [...people.keys()];
  const known = new Map<string, ApiUser>();
  for (let i = 0; i < ids.length; i += 50) {
    const q = ids.slice(i, i + 50).map((id) => `accountId=${encodeURIComponent(id)}`).join('&');
    const r = await http.json<{ values?: ApiUser[] }>('jira', 'GET', `/rest/api/3/user/bulk?maxResults=50&${q}`);
    for (const u of r.values ?? []) if (u.accountId) known.set(u.accountId, u);
  }
  return [...people.values()]
    .filter((e) => { const u = known.get(e.accountId); return !!u && u.active !== false && (u.accountType ?? 'atlassian') === 'atlassian'; })
    .slice(0, CONTINUITY_CAPS.people)
    .map((e) => ({ accountId: e.accountId, name: known.get(e.accountId)?.displayName ?? e.name, why: [...e.why] }));
}

export async function startContinuity(http: Http, repo: Repo, projectKey: string, by: string, nowIso: string): Promise<ContinuityState> {
  const key = projectKey.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,19}$/.test(key)) throw new Error('Give a project key, for example OPS.');
  const st: ContinuityState = { projectKey: key, startedAt: nowIso, by, people: await projectPeople(http, key), results: {}, done: false };
  st.done = st.people.length === 0;
  await repo.setKv(CONTINUITY_KEY, st);
  return st;
}

/** Scan the next person in memory, within the time budget of one call. */
export async function continuityStep(
  deps: { http: Http; repo: Repo; actor: string; siteUrl: string; graph?: GraphClient; budgetMs?: number },
): Promise<ContinuityState | undefined> {
  const st = await deps.repo.getKv<ContinuityState>(CONTINUITY_KEY);
  if (!st || st.done) return st;
  const next = st.people.find((x) => !st.results[x.accountId]);
  if (!next) { st.done = true; await deps.repo.setKv(CONTINUITY_KEY, st); return st; }
  let impact: PersonImpact;
  try {
    const svc = caseService({ repo: memoryRepo(), http: deps.http, actor: deps.actor, siteUrl: deps.siteUrl, adapters: {}, ...(deps.graph ? { graph: deps.graph } : {}), budgetMs: deps.budgetMs ?? 18_000 });
    const c = await svc.createCase({ leaverId: next.accountId });
    await svc.startScan(c.id);
    const r = await svc.scanStep(c.id);
    const v = await svc.view(c.id);
    const a = v.analysis;
    const findings = a?.findings ?? [];
    const byMode: Partial<Record<BreakMode, number>> = {};
    for (const f of findings) byMode[f.mode] = (byMode[f.mode] ?? 0) + 1;
    impact = {
      accountId: next.accountId, name: v.snapshot?.leaver.displayName ?? next.name,
      total: a?.headline.total ?? 0, critical: a?.headline.critical ?? 0,
      blocking: findings.filter((f) => BLOCKING_MODES.includes(f.mode)).length,
      byMode,
      top: [...findings].sort((x, y) => y.severity - x.severity).slice(0, 3).map((f) => ({ title: f.title, url: f.url, mode: f.mode, severity: f.severity })),
      partial: !('done' in r && r.done),
    };
  } catch (e) {
    impact = { accountId: next.accountId, name: next.name, total: 0, critical: 0, blocking: 0, byMode: {}, top: [], partial: true, error: e instanceof Error ? e.message : String(e) };
  }
  st.results[next.accountId] = impact;
  st.done = st.people.every((x) => st.results[x.accountId]);
  await deps.repo.setKv(CONTINUITY_KEY, st);
  return st;
}
