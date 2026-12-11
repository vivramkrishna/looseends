// Console resolver: thin glue from UI calls to caseService. Every call is admin-only.
import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';
import type { AutomationScan, RowDecision, Settings, SurfaceId } from '../../shared/types';
import { confluenceAdapters } from '../executor/confluence';
import { jiraAdapters } from '../executor/jira';
import { adminOnly, cachedChecker, type ResolverRequest } from '../guard';
import { CONTINUITY_KEY, type ContinuityState, continuityStep, startContinuity } from '../continuity';
import { isOffboardingTicket, ticketLeaver } from '../offboarding';
import { graph, http, repo } from '../platform';
import { removeStep, SEED_KEY, SEED_VERSION, type SeedState, seedStep } from '../seed';
import { caseService, UserError } from '../service';
import { userAri } from '../twg/client';
import { PERSISTED_QUERIES } from '../twg/queries';
import { startSweep, SWEEP_LAST, SWEEP_STATE, type SweepState, sweepStep } from '../sweep';
import { GUIDE_CHECK, GUIDE_GATE, GUIDE_GATE_ON, GUIDE_ROVO, type GuideFacts, judgeGuide, rovoPrompt } from '../guide';
import { ensureDemoGate, gateAri, GateSetupError } from '../gate-setup';

const isAdmin = cachedChecker(async () => {
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  if (!res.ok) return false;
  const body = (await res.json()) as { permissions?: { ADMINISTER?: { havePermission?: boolean } } };
  return body.permissions?.ADMINISTER?.havePermission === true;
});

type Ctx = {
  accountId?: string;
  siteUrl?: string;
  localId?: string;
  extension?: { issue?: { key?: string; type?: string; typeId?: string }; project?: { key?: string } };
};
const resolver = new Resolver();

function service(ctx: Ctx) {
  return caseService({
    repo, http, graph, actor: ctx.accountId ?? 'unknown', siteUrl: ctx.siteUrl ?? '',
    adapters: { ...jiraAdapters(http), ...confluenceAdapters(http, ctx.accountId ?? '') },
    log: (m) => console.warn(m),
  });
}

/** Admin check, migrations, and errors turned into `{ error }` so the UI can show them. */
function def<P>(key: string, h: (payload: P, svc: ReturnType<typeof service>, ctx: Ctx) => Promise<unknown>, opts: { open?: boolean } = {}) {
  const run = async (req: ResolverRequest<P>) => {
    try {
      await repo.migrate();
      const ctx = req.context as Ctx;
      return await h(req.payload ?? ({} as P), service(ctx), ctx);
    } catch (e) {
      if (e instanceof UserError) return { error: e.message };
      console.error(`${key} failed`, e);
      return { error: `Something went wrong (${e instanceof Error ? e.message : String(e)}). Nothing was changed by this call unless the case log says so.` };
    }
  };
  // The Forge request type is wider than ours; we only read payload and context.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolver.define(key, (opts.open ? run : adminOnly(isAdmin, run)) as any);
}

/** `/jira/settings/apps/{appId}/{envId}` from the module's localId (ari:…:extension/{appId}/{envId}/static/{key}). */
function consolePath(ctx: Ctx): string | undefined {
  const m = /extension\/([0-9a-f-]{36})\/([0-9a-f-]{36})\//.exec(ctx.localId ?? '');
  return m ? `/jira/settings/apps/${m[1]}/${m[2]}` : undefined;
}

async function guideFor(seed: SeedState | undefined) {
  const caseId = await repo.getKv<string>('seed:case');
  const c = caseId ? await repo.getCase(caseId) : undefined;
  const facts: GuideFacts = {
    seedComplete: !!seed?.done && (seed.version ?? 1) >= SEED_VERSION,
    demoScanned: !!c?.verdict,
    ...(c ? { leaverName: c.leaverName } : {}),
    ...(c?.ticketKey ? { ticketKey: c.ticketKey } : {}),
  };
  const [gate, rovo, check] = await Promise.all([
    repo.getKv<GuideFacts['gate']>(GUIDE_GATE), repo.getKv<GuideFacts['rovo']>(GUIDE_ROVO), repo.getKv<GuideFacts['check']>(GUIDE_CHECK),
  ]);
  if (gate && gate.key === facts.ticketKey) facts.gate = gate;
  // Only for the demo project it was added to: a reload makes a new project with a new workflow.
  const on = await repo.getKv<{ at: string; workflow: string; projectId: string }>(GUIDE_GATE_ON);
  if (on && on.projectId === seed?.projectId) facts.gateOnWorkflow = { at: on.at, workflow: on.workflow };
  if (rovo) facts.rovo = rovo;
  if (check) facts.check = check;
  return { steps: judgeGuide(facts), prompt: rovoPrompt(facts.leaverName), ...(facts.ticketKey ? { ticketKey: facts.ticketKey } : {}), gateOn: !!facts.gateOnWorkflow };
}

def('app.init', async (_p, svc, ctx) => {
  const seed = await repo.getKv<SeedState>(SEED_KEY);
  return {
  me: ctx.accountId,
  settings: await svc.settings(),
  seed,
  seedComplete: !!seed?.done && (seed.version ?? 1) >= SEED_VERSION,
  seedCaseId: await repo.getKv<string>('seed:case'),
  graphTest: await repo.getKv<{ ok: boolean; at: string; detail: string }>('graph:test'),
  sweepRan: !!(await repo.getKv<SweepState>(SWEEP_LAST)),
  guide: await guideFor(seed),
  };
});

def('cases.list', async (_p, svc) => ({ cases: await svc.listCases() }));
def<{ leaverId: string; lastDay?: string; managerId?: string; ticketKey?: string; mode?: 'offboard' | 'rescue' | 'role-change'; scope?: { projects?: string[]; spaces?: string[] } }>('case.create', async (p, svc) => ({ case: await svc.createCase(p) }));

/** Orphan sweep from the console: runs as the admin in steps (the weekly run is asApp). */
def('sweep.view', async () => ({ last: await repo.getKv<SweepState>(SWEEP_LAST), running: await repo.getKv<SweepState>(SWEEP_STATE) }));
def('sweep.start', async (_p, svc, ctx) => {
  const st = await startSweep(repo, ctx.accountId ?? 'unknown', new Date().toISOString());
  await svc.audit('sweep.start', undefined, {});
  return { running: st };
});
def('sweep.step', async (_p, svc, ctx) => {
  const info = await http.json<{ baseUrl?: string }>('jira', 'GET', '/rest/api/3/serverInfo');
  const st = await sweepStep(http, repo, info.baseUrl ?? ctx.siteUrl ?? '', 'user');
  if (st?.phase === 'done' && st.by === ctx.accountId) await svc.audit('sweep.finish', undefined, { owners: Object.keys(st.owners).length, scanned: st.scanned });
  return { running: st, done: !st || st.phase === 'done' };
});
/** Team continuity map: in-memory scans of a project's people, one per call (nothing written). */
def('continuity.view', async () => ({ state: await repo.getKv<ContinuityState>(CONTINUITY_KEY) }));
def<{ projectKey: string }>('continuity.start', async (p, svc, ctx) => {
  let st: ContinuityState;
  try { st = await startContinuity(http, repo, p.projectKey ?? '', ctx.accountId ?? 'unknown', new Date().toISOString()); } catch (e) {
    throw new UserError(e instanceof Error ? e.message : String(e));
  }
  await svc.audit('continuity.start', undefined, { projectKey: st.projectKey, people: st.people.length });
  return { state: st };
});
def('continuity.step', async (_p, _svc, ctx) => {
  const info = await http.json<{ baseUrl?: string }>('jira', 'GET', '/rest/api/3/serverInfo');
  return { state: await continuityStep({ http, repo, graph, actor: ctx.accountId ?? 'unknown', siteUrl: info.baseUrl ?? ctx.siteUrl ?? '' }) };
});
def<{ caseId: string }>('case.delete', async (p, svc) => { await svc.deleteCase(p.caseId); return { ok: true }; });
def<{ caseId: string }>('case.announce', async (p, svc) => ({ announced: await svc.announce(p.caseId) }));
def<{ caseId: string }>('case.view', async (p, svc) => svc.view(p.caseId));

def<{ caseId: string }>('scan.start', async (p, svc) => svc.startScan(p.caseId));
def<{ caseId: string }>('scan.step', async (p, svc) => svc.scanStep(p.caseId));

def<{ caseId: string; rowKey: string; decision: RowDecision | null }>('decision.set', async (p, svc) => ({ decisions: await svc.setDecision(p.caseId, p.rowKey, p.decision) }));
def<{ caseId: string; rowKeys: string[]; decision: RowDecision | null }>('decision.bulk', async (p, svc) => ({
  decisions: await svc.setDecisions(p.caseId, (p.rowKeys ?? []).slice(0, 500).map((rowKey) => ({ rowKey, decision: p.decision }))),
}));
def<{ caseId: string }>('decision.simulate', async (p, svc) => ({ rows: await svc.simulateSuccessor(p.caseId) }));
def<{ caseId: string }>('plan.build', async (p, svc) => svc.buildPlan(p.caseId));
def<{ caseId: string }>('plan.approve', async (p, svc) => ({ items: await svc.approve(p.caseId) }));
def<{ caseId: string }>('plan.dryRun', async (p, svc) => svc.dryRunStep(p.caseId));
def<{ caseId: string }>('plan.execute', async (p, svc) => svc.execStep(p.caseId));
def<{ caseId: string; itemId?: string }>('plan.undo', async (p, svc) => svc.undo(p.caseId, p.itemId));

def<{ caseId: string; scan: AutomationScan | null }>('automation.set', async (p, svc) => svc.setAutomation(p.caseId, p.scan ?? null));
def<{ caseId: string; reason: string | null }>('gate.override', async (p, svc) => ({ override: await svc.overrideGate(p.caseId, p.reason ?? null) }));

/**
 * Issue panel. Anyone who can see the ticket gets the status; names, counts and actions are
 * for Jira admins only. The ticket key comes from the Forge context, never from the payload.
 */
def('panel.view', async (_p, svc, ctx) => {
  const issueKey = ctx.extension?.issue?.key;
  const projectKey = ctx.extension?.project?.key;
  if (!issueKey) return { error: 'No work item in context.' };
  const admin = !!ctx.accountId && (await isAdmin(ctx.accountId));
  const s = await svc.settings();
  const issue = ctx.extension?.issue;
  const configured = isOffboardingTicket(s, projectKey, { ...(issue?.typeId ? { id: issue.typeId } : {}), ...(issue?.type ? { name: issue.type } : {}) });
  const found = configured ? await svc.caseForTicket(issueKey) : undefined;
  if (!admin) return { admin, configured, issueKey, verdict: found?.verdict?.value ?? found?.case.verdict ?? null };
  let suggestedLeaverId: string | undefined;
  if (configured && !found && s.leaverField) {
    try { suggestedLeaverId = (await ticketLeaver(http, { ...s, offboardingProjects: [], offboardingIssueTypes: [] }, issueKey)).leaverId; } catch { /* field unreadable: the admin picks */ }
  }
  return { admin, configured, issueKey, consolePath: consolePath(ctx), ...(found ? { found } : {}), ...(suggestedLeaverId ? { suggestedLeaverId } : {}) };
}, { open: true });
def<{ leaverId: string; lastDay?: string }>('panel.start', async (p, svc, ctx) => {
  const issueKey = ctx.extension?.issue?.key;
  if (!issueKey) throw new UserError('No work item in context.');
  if (await svc.caseForTicket(issueKey)) throw new UserError('This ticket already has a case.');
  return { case: await svc.createCase({ leaverId: p.leaverId, ticketKey: issueKey, ...(p.lastDay ? { lastDay: p.lastDay } : {}) }) };
});
/** Incoming handovers: any signed-in person, only their own items in announced cases. */
def('incoming.view', async (_p, svc, ctx) => {
  if (!ctx.accountId) throw new UserError('Sign in first.');
  return { cases: await svc.incoming(ctx.accountId), consolePath: consolePath(ctx) };
}, { open: true });
def<{ caseId: string; rowKey: string; state: 'accepted' | 'declined'; reason?: string }>('incoming.respond', async (p, svc, ctx) => {
  if (!ctx.accountId) throw new UserError('Sign in first.');
  if (p.state !== 'accepted' && p.state !== 'declined') throw new UserError('Accept or decline.');
  return { answer: await svc.respond(p.caseId, p.rowKey, p.state, p.reason) };
}, { open: true });
def<{ caseId: string }>('panel.comment', async (p, svc) => svc.postSummary(p.caseId));
def<{ caseId: string }>('plan.retry', async (p, svc) => ({ retried: await svc.retryFailed(p.caseId) }));
def<{ caseId: string; spaceKey: string }>('runbook.publish', async (p, svc) => svc.publishRunbook(p.caseId, p.spaceKey ?? ''));
def<{ caseId: string }>('case.csv', async (p, svc) => svc.exportCsv(p.caseId));
def<{ caseId: string; key: string; state: 'done' | 'na' | null; note?: string }>('checklist.tick', async (p, svc) => ({ checklist: await svc.tick(p.caseId, p.key, p.state, p.note) }));
def<{ caseId: string; surface: SurfaceId; note: string | null }>('coverage.attest', async (p, svc) => ({ attestations: await svc.attest(p.caseId, p.surface, p.note) }));
def<{ caseId: string }>('verdict.refresh', async (p, svc) => ({ verdict: await svc.refreshVerdict(p.caseId) }));

def<{ caseId?: string }>('audit.list', async (p, svc) => ({ entries: (await svc.auditLog(p.caseId)).slice(-500) }));
def('audit.verify', async (_p, svc) => svc.verifyAudit());

/** Settings → Graph status: run the teammates query for the admin and keep the result for the first-run card. */
def('graph.test', async (_p, _svc, ctx) => {
  const at = new Date().toISOString();
  let status: { ok: boolean; at: string; detail: string };
  try {
    const r = await graph.custom('graph_test', PERSISTED_QUERIES.teammates, { userId: userAri(ctx.accountId ?? '') });
    status = { ok: true, at, detail: `the graph answered (${r.rows.length} teammate row(s) for you)` };
  } catch (e) {
    status = { ok: false, at, detail: e instanceof Error ? e.message : String(e) };
  }
  await repo.setKv('graph:test', status);
  return { status };
});

def('settings.userFields', async (_p, svc) => ({ fields: await svc.userFieldOptions() }));

def<Partial<Settings>>('settings.save', async (p, svc) => {
  const allowed: Partial<Settings> = {};
  if (typeof p.requireChecklist === 'boolean') allowed.requireChecklist = p.requireChecklist;
  if (typeof p.blockOnCriticalKnowledge === 'boolean') allowed.blockOnCriticalKnowledge = p.blockOnCriticalKnowledge;
  if (typeof p.defaultSuccessor === 'string') allowed.defaultSuccessor = p.defaultSuccessor;
  if (typeof p.sweepEnabled === 'boolean') allowed.sweepEnabled = p.sweepEnabled;
  if (typeof p.taskProject === 'string') allowed.taskProject = p.taskProject.trim().toUpperCase().slice(0, 20);
  if (Array.isArray(p.offboardingProjects)) allowed.offboardingProjects = p.offboardingProjects.map((k) => String(k).trim().toUpperCase()).filter(Boolean).slice(0, 20);
  if (Array.isArray(p.offboardingIssueTypes)) allowed.offboardingIssueTypes = p.offboardingIssueTypes.map((k) => String(k).trim().slice(0, 60)).filter(Boolean).slice(0, 20);
  if (typeof p.leaverField === 'string') {
    const f = p.leaverField.trim();
    if (f && !/^customfield_\d+$/.test(f)) throw new UserError('The leaver field must be a field id like customfield_10050 (Jira settings → Work items → Fields).');
    allowed.leaverField = f;
  }
  if (typeof p.autoStart === 'boolean') allowed.autoStart = p.autoStart;
  if (typeof p.requireAcceptance === 'boolean') allowed.requireAcceptance = p.requireAcceptance;
  if (typeof p.firstRunHidden === 'boolean') allowed.firstRunHidden = p.firstRunHidden;
  if (typeof p.runbookSpaceKey === 'string') allowed.runbookSpaceKey = p.runbookSpaceKey.trim().toUpperCase().slice(0, 255);
  if (p.retentionDays !== undefined) {
    const d = Number(p.retentionDays);
    if (!Number.isInteger(d) || (d !== 0 && (d < 30 || d > 3650))) throw new UserError('Keep cases for 30 to 3650 days, or 0 to keep them.');
    allowed.retentionDays = d;
  }
  if (allowed.autoStart) {
    const cur = { ...(await svc.settings()), ...allowed };
    if (!cur.offboardingProjects?.length || !cur.leaverField) throw new UserError('Auto-start needs the offboarding project(s) and the leaver field set first.');
  }
  return { settings: await svc.saveSettings(allowed) };
});

/** Demo data: seed in steps, then open a case for the admin as the demo leaver. */
def('seed.step', async (_p, svc, ctx) => {
  const st = await seedStep(http, repo, ctx.accountId ?? '');
  if (st.done && !(await repo.getKv<string>('seed:case'))) {
    const c = await svc.createCase({ leaverId: st.me, isDemo: true, ...(st.ticketKey ? { ticketKey: st.ticketKey } : {}) });
    await repo.setKv('seed:case', c.id);
    await svc.audit('seed.load', c.id, { created: st.created.length, expected: st.expected.length });
  }
  return { seed: st, caseId: await repo.getKv<string>('seed:case') };
});

def('seed.remove', async (_p, svc) => {
  const r = await removeStep(http, repo);
  if (r.done) {
    const caseId = await repo.getKv<string>('seed:case');
    if (caseId) {
      await svc.deleteCase(caseId).catch(() => undefined);
      await repo.deleteKv('seed:case');
    }
    await repo.deleteKv(GUIDE_GATE_ON);
    await svc.audit('seed.remove', caseId, { log: r.log.slice(0, 20) });
  }
  return r;
});

/** Judge guide step 3: put the gate on the demo project's workflow (never a workflow other projects use). */
def('guide.addGate', async (_p, svc, ctx) => {
  const seed = await repo.getKv<SeedState>(SEED_KEY);
  if (!seed?.done || !seed.projectId) throw new UserError('Load the demo data first.');
  const ari = gateAri(ctx.localId);
  if (!ari) throw new UserError('Could not tell which Loose Ends install this is. Add the gate in the workflow editor.');
  try {
    const r = await ensureDemoGate(http, seed.projectId, ari);
    await repo.setKv(GUIDE_GATE_ON, { at: new Date().toISOString(), workflow: r.workflow, projectId: seed.projectId });
    await svc.audit('guide.gate', undefined, { result: r.result, workflow: r.workflow, transitions: r.transitions });
    return r;
  } catch (e) {
    if (e instanceof GateSetupError) throw new UserError(e.message);
    throw e;
  }
});

/** Live check: expected demo findings vs what the demo case's last scan found. */
def('seed.check', async (_p, svc) => {
  const st = await repo.getKv<SeedState>(SEED_KEY);
  const caseId = await repo.getKv<string>('seed:case');
  if (!st || !caseId) throw new UserError('Load the demo data first.');
  const v = await svc.view(caseId);
  if (!v.analysis) throw new UserError('Scan the demo case first.');
  const found = new Set(v.analysis.findings.map((f) => `${f.surface}:${f.ref.id}`));
  // An object this case already moved (and read back) no longer belongs to the person: that's not a miss.
  const moved = new Set(v.plan.filter((i) => i.state === 'VERIFIED').map((i) => i.ref.id));
  // Boards are fixed through their filter; seeds older than `via` count a board as moved when every seeded filter was.
  const filtersMoved = st.expected.filter((e) => e.surface === 'J1').every((e) => moved.has(e.id));
  const isMoved = (e: (typeof st.expected)[number]) => moved.has(e.id) || (e.surface === 'J5' && (e.via ? moved.has(e.via) : filtersMoved));
  const rows = st.expected.map((e) => ({ ...e, found: found.has(`${e.surface}:${e.id}`), moved: !found.has(`${e.surface}:${e.id}`) && isMoved(e) }));
  const expectedKeys = new Set(st.expected.map((e) => `${e.surface}:${e.id}`));
  const extra = v.analysis.findings
    .filter((f) => !expectedKeys.has(`${f.surface}:${f.ref.id}`))
    .map((f) => ({ surface: f.surface, id: f.ref.id, title: f.title, mode: f.mode }));
  const out = { rows, extra, foundCount: rows.filter((r) => r.found).length, movedCount: rows.filter((r) => r.moved).length, expectedCount: rows.length, coverage: v.snapshot?.coverage ?? [] };
  await repo.setKv(GUIDE_CHECK, { at: new Date().toISOString(), found: out.foundCount + out.movedCount, expected: out.expectedCount });
  return out;
});

export const handler = resolver.getDefinitions();
