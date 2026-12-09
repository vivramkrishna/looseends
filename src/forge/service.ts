// caseService (plan §7.3 rule 10): the console, ticket panel, validator and Rovo actions all go
// through here. No Forge imports: repo, http and the clock are injected.
import { analyse, approvePlan, buildPlan, isBlocking, isResolved, resolveSettings } from '../engine';
import { compareScans } from '../engine/automation/parse';
import { type CaseScope, scopeSnapshot } from '../engine/scope';
import { appendAudit, type AuditEntry, verifyChain } from '../shared/audit';
import { VERDICT_PROPERTY_KEY } from '../shared/brand';
import type {
  AccessFacts, Analysis, Attestation, AutomationScan, CaseState, ChecklistTick, OrgSnapshot, Person, PlanItem, RowDecision, Settings, SurfaceId,
} from '../shared/types';
import { canViewSpace, personOf } from './collectors/people';
import { type FieldDef, isUserPickerField } from './collectors/jira';
import type { GraphClient } from './twg/client';
import { dueBefore, knowledgeTaskAdapter, type TaskOptions } from './executor/tasks';
import { buildRunbook, runbookTitle } from '../engine/runbook/storage';
import { auditCsv, type ExecutionMeta, planCsv } from '../engine/runbook/csv';
import { HANDOVER_LABEL } from '../shared/brand';
import { nameOf } from '../engine/util';
import { executeStep, undoItem, UNDO_NEEDS_ACTIVE_LEAVER, type Adapter, type ExecStore, type PrecheckResult } from './executor/runner';
import { type Http, HttpError, p } from './http';
import { type CaseRow, type Repo, SeqConflict } from './store/repo';
import { loadSnapshot, progressOf, runScanStep, scanJobs, type StepResult } from './steps';

export interface ServiceDeps {
  repo: Repo;
  http: Http;
  actor: string;
  siteUrl: string;
  adapters: Partial<Record<PlanItem['action'], Adapter>>;
  graph?: GraphClient;
  now?: () => number;
  newId?: () => string;
  log?: (m: string) => void;
  budgetMs?: number;
}

/** Per-case workflow timestamps: Execute needs a dry run newer than the last plan change (§12.2). */
export interface CaseFlow { planAt?: string; approvedAt?: string; dryRunAt?: string; verifyScanAt?: string; executedAt?: string }
export interface DryRunRow { status: PrecheckResult['status']; now?: string; message?: string }
export interface DryRun { startedAt: string; done: boolean; results: Record<string, DryRunRow> }

export class UserError extends Error {}

export interface GateOverride { by: string; at: string; reason: string }
/** A successor's answer on the Incoming handovers page, keyed by row; it counts only while `to` is still the row's successor. */
export interface Acceptance { to: string; state: 'accepted' | 'declined'; reason?: string; at: string }
const HELD_NOTE = /^(Declined by the successor|Waiting for the successor)/;
export interface IncomingCase {
  caseId: string; leaverName: string; lastDay?: string;
  items: Array<{ rowKey: string; title: string; url: string; why: string[]; kind: 'TRANSFER' | 'WALKTHROUGH'; answer?: Acceptance }>;
}
/** Issue property `looseends.verdict` on the offboarding ticket; the validator reads it. */
export interface VerdictProperty { verdict: string; caseId: string; at: string; name: string; open: number; unchecked: number; checklist?: number; override?: GateOverride }

const MAX_AUTOMATION_RULES = 2000;
/** Not an Atlassian account: the demo-only pretend successor (never written anywhere). */
export const SIMULATED_SUCCESSOR = 'looseends-simulated-successor';

const LOCK_TTL_MS = 30_000;
const WRITE_STATES = new Set(['APPROVED']);

export function caseService(deps: ServiceDeps) {
  const { repo, http, actor } = deps;
  const now = deps.now ?? Date.now;
  const iso = () => new Date(now()).toISOString();
  const newId = deps.newId ?? (() => globalThis.crypto.randomUUID());

  async function audit(type: string, caseId: string | undefined, payload: unknown): Promise<AuditEntry> {
    for (let i = 0; i < 5; i++) {
      const entry = appendAudit(await repo.lastAudit(), { at: iso(), actor, ...(caseId ? { caseId } : {}), type, payload });
      try { await repo.insertAudit(entry); return entry; } catch (e) { if (!(e instanceof SeqConflict)) throw e; }
    }
    throw new Error('could not write the audit log (too many concurrent writers)');
  }

  async function mustCase(id: string): Promise<CaseRow> {
    const c = await repo.getCase(id);
    if (!c || c.deletedAt) throw new UserError('That case does not exist.');
    return c;
  }

  const flowKey = (id: string) => `flow:${id}`;
  const flow = async (id: string) => (await repo.getKv<CaseFlow>(flowKey(id))) ?? {};
  const setFlow = async (id: string, patch: Partial<CaseFlow>) => repo.setKv(flowKey(id), { ...(await flow(id)), ...patch });

  async function settings(): Promise<Settings> {
    return resolveSettings((await repo.getKv<Partial<Settings>>('settings')) ?? {});
  }

  async function withLock<T>(caseId: string, f: () => Promise<T>): Promise<T | { busy: true }> {
    const token = newId();
    if (!(await repo.tryLock(`case:${caseId}`, token, LOCK_TTL_MS, now()))) return { busy: true };
    try { return await f(); } finally { await repo.unlock(`case:${caseId}`, token); }
  }

  async function caseState(c: CaseRow, items?: PlanItem[]): Promise<CaseState> {
    const f = await flow(c.id);
    const st: CaseState = {
      caseId: c.id,
      today: iso().slice(0, 10),
      planItems: items ?? await repo.listPlan(c.id),
      checklist: (await repo.getKv<Record<string, ChecklistTick>>(`checklist:${c.id}`)) ?? {},
      attestations: (await repo.getKv<Partial<Record<SurfaceId, Attestation>>>(`attest:${c.id}`)) ?? {},
    };
    if (c.lastDay) st.lastDay = c.lastDay;
    if (c.managerId) st.managerId = c.managerId;
    if (f.verifyScanAt) st.verifyScanAt = f.verifyScanAt;
    return st;
  }

  async function decisions(caseId: string) {
    return (await repo.getKv<Record<string, RowDecision>>(`decisions:${caseId}`)) ?? {};
  }

  async function acceptances(caseId: string) {
    return (await repo.getKv<Record<string, Acceptance>>(`accept:${caseId}`)) ?? {};
  }

  /**
   * Items a successor's answer holds back: anything they declined, and (with requireAcceptance) anything they
   * have not accepted. A role grant waits until its person has accepted something in the case.
   */
  async function heldBack(caseId: string, items: PlanItem[]): Promise<Map<string, string>> {
    const s = await settings();
    const acc = await acceptances(caseId);
    const answer = (i: PlanItem) => { const a = acc[`${i.ref.surface}:${i.ref.id}`]; return a && a.to === i.to ? a : undefined; };
    const acceptedBy = new Set(Object.values(acc).filter((a) => a.state === 'accepted').map((a) => a.to));
    const out = new Map<string, string>();
    for (const i of items) {
      if (!i.to || i.to === SIMULATED_SUCCESSOR) continue;
      const a = answer(i);
      if (a?.state === 'declined') out.set(i.id, `Declined by the successor${a.reason ? `: ${a.reason}` : ''}. Pick someone else and re-plan.`);
      else if (s.requireAcceptance && (i.action === 'ROLE_ACTOR_ADD' || i.action === 'PERMISSION_GRANT_ADD' ? !acceptedBy.has(i.to) : a?.state !== 'accepted')) out.set(i.id, 'Waiting for the successor to accept on the Incoming handovers page.');
    }
    return out;
  }

  async function analysed(c: CaseRow): Promise<{ snapshot: OrgSnapshot; analysis: Analysis; settings: Settings } | undefined> {
    const snapshot = await loadSnapshot(repo, c.id);
    if (!snapshot) return undefined;
    // The automation upload belongs to the case, not to one scan: it survives re-scans.
    const automation = await repo.getKv<AutomationScan>(`automation:${c.id}`);
    if (automation) snapshot.automation = automation;
    const s = await settings();
    const appAccountId = await repo.getMeta<string>(c.id, 'appAccountId');
    if (appAccountId) s.appAccountId = appAccountId;
    const scope = c.mode === 'role-change' ? await repo.getKv<CaseScope>(`scope:${c.id}`) : undefined;
    const scoped = scope ? scopeSnapshot(snapshot, scope) : snapshot;
    return { snapshot: scoped, analysis: analyse(scoped, s, await caseState(c), await decisions(c.id)), settings: s };
  }

  /**
   * Store the verdict on the case and mirror it to the ticket's issue property, which the deactivation gate
   * reads (S11). The property is rewritten every time (counts change without the verdict changing).
   */
  async function publishVerdict(c: CaseRow, a: Analysis) {
    const value = a.verdict.value;
    if (c.verdict !== value) {
      await repo.updateCase(c.id, { verdict: value, verdictAt: iso() });
      await audit('verdict', c.id, { verdict: value, was: c.verdict ?? null });
    }
    if (!c.ticketKey) return;
    const items = await repo.listPlan(c.id);
    const s = await settings();
    const open = new Set(a.findings.filter((f) => isBlocking(f, s) && !isResolved(f, items)).map((f) => `${f.ref.surface}:${f.ref.id}`)).size;
    const unchecked = a.verdict.reasons.filter((r) => r.code === 'V_COVERAGE' || r.code === 'V_AUTOMATION').length;
    const checklist = a.verdict.reasons.filter((r) => r.code === 'V_CHECKLIST_ITEM').length;
    const override = await repo.getKv<GateOverride>(`override:${c.id}`);
    const property: VerdictProperty = { verdict: value, caseId: c.id, at: iso(), name: c.leaverName, open, unchecked, checklist, ...(override ? { override } : {}) };
    try {
      // Failure here must not hide the verdict in the console.
      await http.json('jira', 'PUT', p`/rest/api/3/issue/${c.ticketKey}/properties/${VERDICT_PROPERTY_KEY}`, property);
    } catch (e) { deps.log?.(`verdict property on ${c.ticketKey} failed: ${String(e)}`); }
  }

  /** A successor picked by hand may not be in the snapshot yet: read them (never their email). */
  async function ensurePerson(caseId: string, accountId: string) {
    const people = (await repo.getMeta<Record<string, Person>>(caseId, 'people')) ?? {};
    if (people[accountId]) return;
    try {
      people[accountId] = personOf(await http.json('jira', 'GET', p`/rest/api/3/user?accountId=${accountId}`));
    } catch (e) {
      if (e instanceof HttpError && e.missing) throw new UserError('No such person on this site.');
      throw e;
    }
    await repo.putMeta(caseId, 'people', people);
  }

  /**
   * Before planning, check that each chosen successor can be assigned in the projects involved and can view
   * the spaces involved, so the engine plans a grant (or a manual step) instead of failing at execute time (§9.6.4).
   */
  async function ensureAccess(caseId: string) {
    const chosen = [...new Set(Object.values(await decisions(caseId)).map((d) => ('to' in d ? d.to : undefined)).filter((x): x is string => !!x && x !== SIMULATED_SUCCESSOR))].slice(0, 10);
    const objects = await repo.listObjects(caseId);
    const keys = [...new Set(objects.filter((o) => ['J7', 'J8', 'J9'].includes(o.ref.surface)).map((o) => o.projectKey).filter((k): k is string => !!k))].slice(0, 10);
    const spaceKeys = [...new Set(objects.filter((o) => o.ref.surface === 'C1' && !o.personalSpaceOf).map((o) => o.spaceKey).filter((k): k is string => !!k))].slice(0, 10);
    let calls = 0;
    for (const id of chosen) {
      const access = (await repo.getMeta<AccessFacts>(caseId, `access:${id}`)) ?? {};
      const assignable = { ...(access.assignable ?? {}) };
      let changed = false;
      for (const pk of keys) {
        if (assignable[pk] !== undefined || calls >= 40) continue;
        calls++;
        try {
          const users = await http.json<Array<{ accountId?: string }>>('jira', 'GET', p`/rest/api/3/user/assignable/search?project=${pk}&accountId=${id}`);
          assignable[pk] = users.some((u) => u.accountId === id);
          changed = true;
        } catch (e) { deps.log?.(`assignable check ${pk} failed: ${String(e)}`); }
      }
      const spaceView = { ...(access.spaceView ?? {}) };
      for (const sk of spaceKeys) {
        if (spaceView[sk] !== undefined || calls >= 40) continue;
        calls++;
        try {
          const view = await canViewSpace(http, repo, caseId, sk, id);
          if (view !== undefined) { spaceView[sk] = view; changed = true; }
        } catch (e) { deps.log?.(`space view check ${sk} failed: ${String(e)}`); }
      }
      if (changed) await repo.putMeta(caseId, `access:${id}`, { ...access, assignable, spaceView });
    }
  }

  /** Static adapters plus the walkthrough-task adapter, which needs the case (project, due date, names). */
  async function adaptersFor(c: CaseRow): Promise<Partial<Record<PlanItem['action'], Adapter>>> {
    const people = (await repo.getMeta<Record<string, Person>>(c.id, 'people')) ?? {};
    const leaver = await repo.getMeta<Person>(c.id, 'leaver');
    const s = await settings();
    const projectKey = c.ticketKey?.split('-')[0] ?? s.taskProject;
    const opts: TaskOptions = { nameOf: (id) => (id && (people[id]?.displayName ?? (leaver?.accountId === id ? leaver.displayName : undefined))) || 'the successor' };
    if (!(await announced(c))) opts.confidential = true;
    if (projectKey) opts.projectKey = projectKey;
    if (c.lastDay) opts.dueDate = dueBefore(c.lastDay);
    return { ...deps.adapters, KNOWLEDGE_TASK: knowledgeTaskAdapter(http, opts) };
  }

  /**
   * Confidential mode (plan §21.2, default on): until an admin presses Announce, nothing visible to others is
   * created (runbook page, ticket comment, walkthrough tasks). Demo cases start announced.
   */
  async function announced(c: CaseRow): Promise<boolean> {
    return c.isDemo || !!(await repo.getKv<{ by: string; at: string }>(`announce:${c.id}`));
  }
  async function mustBeAnnounced(c: CaseRow, what: string) {
    if (!(await announced(c))) throw new UserError(`This case is confidential: press Announce before ${what}.`);
  }

  const execStore = (): ExecStore => ({
    hasApplied: (id) => repo.hasApplied(id),
    record: (id, phase, ok, detail) => repo.recordExecution({ planItemId: id, phase, at: iso(), ok, ...(detail ? { detail } : {}) }),
  });

  return {
    audit,
    settings,

    async listCases() {
      return repo.listCases();
    },

    async createCase(input: { leaverId: string; lastDay?: string; managerId?: string; ticketKey?: string; isDemo?: boolean; mode?: 'offboard' | 'rescue' | 'role-change'; scope?: { projects?: string[]; spaces?: string[] } }) {
      if (!input.leaverId) throw new UserError('Pick the person who is leaving.');
      if (input.lastDay && !/^\d{4}-\d{2}-\d{2}$/.test(input.lastDay)) throw new UserError('Last day must be a date (YYYY-MM-DD).');
      let leaverName: string;
      try {
        leaverName = (await http.json<{ displayName?: string }>('jira', 'GET', p`/rest/api/3/user?accountId=${input.leaverId}`)).displayName ?? 'Unknown user';
      } catch (e) {
        if (e instanceof HttpError && e.missing) throw new UserError('No such person on this site.');
        throw e;
      }
      const c: CaseRow = { id: newId(), leaverId: input.leaverId, leaverName, createdBy: actor, createdAt: iso(), step: 'scan', isDemo: input.isDemo === true };
      if (input.lastDay) c.lastDay = input.lastDay;
      if (input.managerId) c.managerId = input.managerId;
      if (input.ticketKey) c.ticketKey = input.ticketKey;
      if (input.mode === 'rescue') c.mode = 'rescue';
      let scope: CaseScope | undefined;
      if (input.mode === 'role-change') {
        const clean = (l?: string[]) => [...new Set((l ?? []).map((k) => String(k).trim().toUpperCase()).filter((k) => /^[A-Z0-9~_]{1,255}$/.test(k)))].slice(0, 20);
        scope = { projects: clean(input.scope?.projects), spaces: clean(input.scope?.spaces) };
        if (scope.projects.length + scope.spaces.length === 0) throw new UserError('Name the projects or spaces they are moving away from.');
        c.mode = 'role-change';
      }
      await repo.insertCase(c);
      if (scope) await repo.setKv(`scope:${c.id}`, scope);
      await audit('case.create', c.id, { leaverId: c.leaverId, lastDay: c.lastDay ?? null, ticketKey: c.ticketKey ?? null, isDemo: c.isDemo, mode: c.mode ?? 'offboard' });
      return c;
    },

    /**
     * Delete = purge (plan §14.3): snapshot, plan, decisions and per-case state go; the audit entries stay
     * with their payload replaced by {purged: true}, so the hash chain still verifies.
     */
    async deleteCase(caseId: string) {
      await mustCase(caseId);
      for (const i of await repo.listPlan(caseId)) await repo.clearExecutions(i.id);
      await repo.replacePlan(caseId, []);
      await repo.clearSnapshot(caseId);
      await repo.replaceJobs(caseId, []);
      for (const k of ['decisions', 'checklist', 'attest', 'flow', 'dryrun', 'planBlocked', 'runbook', 'automation', 'automation:cmp', 'override', 'announce', 'accept', 'scope']) await repo.deleteKv(`${k}:${caseId}`);
      await repo.purgeAudit(caseId);
      await repo.updateCase(caseId, { deletedAt: iso(), leaverName: 'Deleted case', leaverId: 'deleted', managerId: undefined, ticketKey: undefined });
      await audit('case.delete', caseId, { purged: true });
    },

    /**
     * Demo sites have one real person, so nobody can take things over. This plans everything for a clearly
     * labelled pretend successor: plan and dry run work; Execute skips those items and never writes (§18.1).
     */
    async simulateSuccessor(caseId: string) {
      const c = await mustCase(caseId);
      if (!c.isDemo) throw new UserError('A simulated successor is only for the demo case.');
      const people = (await repo.getMeta<Record<string, Person>>(caseId, 'people')) ?? {};
      people[SIMULATED_SUCCESSOR] = { accountId: SIMULATED_SUCCESSOR, displayName: 'Demo successor (simulated)', active: true, accountType: 'atlassian' };
      await repo.putMeta(caseId, 'people', people);
      const a = await analysed(c);
      if (!a) throw new UserError('Run the scan first.');
      const all = await decisions(caseId);
      const rows = a.analysis.rows.filter((r) => !all[r.key] && r.actions.some((x) => x.action !== 'MANUAL'));
      for (const r of rows) all[r.key] = { kind: 'TRANSFER', to: SIMULATED_SUCCESSOR, by: actor };
      await repo.setKv(`decisions:${caseId}`, all);
      await audit('decision.simulate', caseId, { rows: rows.length });
      return rows.length;
    },

    async startScan(caseId: string) {
      const c = await mustCase(caseId);
      return withLock(caseId, async () => {
        // People named in decisions or the plan stay known, so a re-scan still shows their names.
        const people = (await repo.getMeta<Record<string, Person>>(caseId, 'people')) ?? {};
        const named = new Set<string>();
        for (const d of Object.values(await decisions(caseId))) if ('to' in d && d.to) named.add(d.to);
        for (const i of await repo.listPlan(caseId)) { if (i.to) named.add(i.to); if (i.from) named.add(i.from); }
        const keep = Object.fromEntries(Object.entries(people).filter(([id]) => named.has(id)));
        await repo.clearSnapshot(caseId);
        if (Object.keys(keep).length > 0) await repo.putMeta(caseId, 'people', keep);
        await repo.putMeta(caseId, 'takenAt', iso());
        // People get renamed (marriage, preferred name): show the current name. A failed lookup keeps the old one.
        try {
          const name = (await http.json<{ displayName?: string }>('jira', 'GET', p`/rest/api/3/user?accountId=${c.leaverId}`)).displayName;
          if (name && name !== c.leaverName) await repo.updateCase(caseId, { leaverName: name });
        } catch { /* keep the stored name */ }
        await repo.replaceJobs(caseId, scanJobs(caseId, iso()));
        await audit('scan.start', caseId, { leaverId: c.leaverId });
        return { started: true, progress: await progressOf(repo, caseId) };
      });
    },

    async scanStep(caseId: string): Promise<StepResult | { busy: true }> {
      const c = await mustCase(caseId);
      return withLock(caseId, async () => {
        const wasDone = (await repo.listJobs(caseId)).every((j) => j.state === 'done' || j.state === 'failed');
        const res = await runScanStep(
          { http, repo, caseId, leaverId: c.leaverId, siteUrl: deps.siteUrl, actorId: actor, ...(deps.graph ? { graph: deps.graph } : {}) },
          { now, ...(deps.budgetMs !== undefined ? { budgetMs: deps.budgetMs } : {}), ...(deps.log ? { log: deps.log } : {}) },
        );
        if (res.done && !wasDone) {
          const items = await repo.listPlan(caseId);
          if (items.some((i) => i.state === 'VERIFIED' || i.state === 'UNDONE')) await setFlow(caseId, { verifyScanAt: iso() });
          const a = await analysed(c);
          await audit('scan.finish', caseId, {
            objects: a?.snapshot.objects.length ?? 0, findings: a?.analysis.findings.length ?? 0,
            coverage: (a?.snapshot.coverage ?? []).map((x) => `${x.surface}:${x.status}`),
          });
          if (c.step === 'scan') await repo.updateCase(caseId, { step: 'impact' });
          if (a) await publishVerdict({ ...c, ...(await repo.getCase(caseId)) }, a.analysis);
        }
        return res;
      });
    },

    async scanProgress(caseId: string) {
      await mustCase(caseId);
      return progressOf(repo, caseId);
    },

    /** Everything the case view needs in one call. */
    async view(caseId: string) {
      const c = await mustCase(caseId);
      const a = await analysed(c);
      const items = await repo.listPlan(caseId);
      return {
        case: c,
        flow: await flow(caseId),
        progress: await progressOf(repo, caseId),
        snapshot: a ? { takenAt: a.snapshot.takenAt, siteUrl: a.snapshot.siteUrl, leaver: a.snapshot.leaver, people: a.snapshot.people, coverage: a.snapshot.coverage } : undefined,
        analysis: a?.analysis,
        decisions: await decisions(caseId),
        plan: items,
        planBlocked: (await repo.getKv<Array<{ rowKey: string; reason: string }>>(`planBlocked:${caseId}`)) ?? [],
        dryRun: await repo.getKv<DryRun>(`dryrun:${caseId}`),
        runbook: await repo.getKv<{ pageId: string; spaceKey: string; url?: string }>(`runbook:${caseId}`),
        runbookSpaceDefault: (await settings()).runbookSpaceKey,
        scope: c.mode === 'role-change' ? await repo.getKv<CaseScope>(`scope:${caseId}`) : undefined,
        acceptances: await acceptances(caseId),
        graph: await repo.getMeta<{ ok: boolean; reason?: string }>(caseId, 'graph:status'),
        automation: await repo.getKv<AutomationScan>(`automation:${caseId}`),
        automationCompare: await repo.getKv<{ resolved: Array<{ ruleId: string; kind: string }>; remaining: Array<{ ruleId: string; kind: string }>; at: string }>(`automation:cmp:${caseId}`),
        override: await repo.getKv<GateOverride>(`override:${caseId}`),
        announced: await announced(c),
        checklist: (await repo.getKv<Record<string, ChecklistTick>>(`checklist:${caseId}`)) ?? {},
        attestations: (await repo.getKv<Partial<Record<SurfaceId, Attestation>>>(`attest:${caseId}`)) ?? {},
        activityNote: a ? await repo.getMeta<string>(caseId, 'activity:note') : undefined,
      };
    },

    async setDecision(caseId: string, rowKey: string, decision: RowDecision | null) {
      return this.setDecisions(caseId, [{ rowKey, decision }]);
    },

    /** One or many row decisions (the bulk bar). People picked by hand are added to the snapshot. */
    async setDecisions(caseId: string, entries: Array<{ rowKey: string; decision: RowDecision | null }>) {
      await mustCase(caseId);
      const all = await decisions(caseId);
      for (const { rowKey, decision } of entries) {
        if (decision === null) { delete all[rowKey]; continue; }
        if ((decision.kind === 'KEEP' || decision.kind === 'NOT_NEEDED') && !decision.reason.trim()) throw new UserError('Say why: a reason is required.');
        if ('to' in decision && decision.to) await ensurePerson(caseId, decision.to);
        all[rowKey] = { ...decision, by: actor };
      }
      await repo.setKv(`decisions:${caseId}`, all);
      await audit(entries.length === 1 ? 'decision.set' : 'decision.bulk', caseId, entries.length === 1 ? entries[0] : { rows: entries.length, decision: entries[0]?.decision ?? null });
      return all;
    },

    async buildPlan(caseId: string) {
      const c = await mustCase(caseId);
      await ensureAccess(caseId);
      const a = await analysed(c);
      if (!a) throw new UserError('Run the scan first.');
      const existing = await repo.listPlan(caseId);
      const input: Parameters<typeof buildPlan>[0] = { caseId, snapshot: a.snapshot, analysis: a.analysis, settings: a.settings, decisions: await decisions(caseId), existing };
      if (c.managerId) input.managerId = c.managerId;
      const built = buildPlan(input);
      const blocked = built.blocked;
      const rowsByKey = new Map(a.analysis.rows.map((r) => [r.key, r]));
      const objByKey = new Map(a.snapshot.objects.map((o) => [`${o.ref.surface}:${o.ref.id}`, o]));
      // An item undone earlier and planned again starts over: it may be executed again (audit keeps the history).
      for (const i of built.items) {
        if (i.state !== 'UNDONE') continue;
        i.state = 'PLANNED';
        delete i.error;
        await repo.clearExecutions(i.id);
      }
      const items = built.items.map((i) => {
        const k = `${i.ref.surface}:${i.ref.id}`;
        const title = rowsByKey.get(k)?.title ?? objByKey.get(k)?.title;
        const url = rowsByKey.get(k)?.url ?? objByKey.get(k)?.url;
        const warnings = i.action === 'PAGE_RESTRICTION_ADD' && actor !== c.leaverId
          ? [...(i.warnings ?? []), 'also adds you: Confluence keeps the person who changes a restriction in it']
          : i.warnings;
        return { ...i, ...(title ? { title } : {}), ...(url ? { url } : {}), ...(warnings ? { warnings } : {}) };
      });
      // Keep the history of items already acted on, even if a re-scan no longer finds their object.
      const kept = existing.filter((e) => !items.some((i) => i.id === e.id) && e.state !== 'PLANNED' && e.state !== 'APPROVED');
      const all = [...items, ...kept.map((k, i) => ({ ...k, order: items.length + i + 1 }))];
      await repo.replacePlan(caseId, all);
      await repo.setKv(`planBlocked:${caseId}`, blocked);
      await repo.deleteKv(`dryrun:${caseId}`);
      await setFlow(caseId, { planAt: iso(), approvedAt: undefined, dryRunAt: undefined });
      await repo.updateCase(caseId, { step: 'approve' });
      await audit('plan.build', caseId, { items: items.length, blocked: blocked.length });
      return { items: all, blocked };
    },

    async approve(caseId: string) {
      await mustCase(caseId);
      const items = approvePlan(await repo.listPlan(caseId));
      for (const i of items) await repo.updatePlanItem(caseId, i);
      await setFlow(caseId, { approvedAt: iso(), dryRunAt: undefined });
      await repo.deleteKv(`dryrun:${caseId}`);
      await repo.updateCase(caseId, { step: 'dryrun' });
      await audit('plan.approve', caseId, { approved: items.filter((i) => i.state === 'APPROVED').length });
      return items;
    },

    /** Prechecks only, never a write (§12.2). Runs in steps like the scan. */
    async dryRunStep(caseId: string) {
      await mustCase(caseId);
      return withLock(caseId, async () => {
        const f = await flow(caseId);
        if (!f.approvedAt) throw new UserError('Approve the plan first.');
        const prev = await repo.getKv<DryRun>(`dryrun:${caseId}`);
        const run: DryRun = prev && !prev.done ? prev : { startedAt: iso(), done: false, results: {} };
        const start = now();
        const adapters = await adaptersFor(await mustCase(caseId));
        const todo = (await repo.listPlan(caseId)).filter((i) => WRITE_STATES.has(i.state) && adapters[i.action] && !run.results[i.id]);
        for (const item of todo) {
          if (now() - start > (deps.budgetMs ?? 12_000)) break;
          let r: PrecheckResult;
          try { r = await adapters[item.action]!.precheck(item); } catch (e) { r = { status: 'error', message: e instanceof Error ? e.message : String(e) }; }
          run.results[item.id] = { status: r.status, ...(r.status === 'drifted' && r.now ? { now: r.now } : {}), ...(r.status === 'error' ? { message: r.message } : {}) };
        }
        run.done = todo.every((i) => run.results[i.id]);
        await repo.setKv(`dryrun:${caseId}`, run);
        if (run.done) {
          await setFlow(caseId, { dryRunAt: iso() });
          await repo.updateCase(caseId, { step: 'execute' });
          const counts: Record<string, number> = {};
          for (const r of Object.values(run.results)) counts[r.status] = (counts[r.status] ?? 0) + 1;
          await audit('plan.dryrun', caseId, counts);
        }
        return run;
      });
    },

    async execStep(caseId: string) {
      const c = await mustCase(caseId);
      return withLock(caseId, async () => {
        const f = await flow(caseId);
        if (!f.dryRunAt || !f.approvedAt || !f.planAt || f.dryRunAt < f.planAt || f.dryRunAt < f.approvedAt) {
          throw new UserError('Run a dry run after the last plan change first.');
        }
        const all = await repo.listPlan(caseId);
        const adapters = await adaptersFor(c);
        // The demo's simulated successor is plan and dry run only: never written to the site.
        for (const i of all.filter((x) => x.to === SIMULATED_SUCCESSOR && x.state === 'APPROVED')) {
          const skipped: PlanItem = { ...i, state: 'SKIPPED', error: 'Simulated successor: dry run only. Invite a colleague to move things for real.' };
          await repo.updatePlanItem(caseId, skipped);
          Object.assign(i, skipped);
        }
        const held = await heldBack(caseId, all.filter((i) => i.state === 'APPROVED'));
        // Note why an item waits; clear the note once the successor has answered.
        for (const i of all.filter((x) => x.state === 'APPROVED')) {
          const want = held.get(i.id);
          if (want === i.error || (!want && !HELD_NOTE.test(i.error ?? ''))) continue;
          if (want) i.error = want; else delete i.error;
          await repo.updatePlanItem(caseId, i);
        }
        const runnable = all.filter((i) => !held.has(i.id) && (adapters[i.action] || i.action === 'KEEP' || i.action === 'NOT_NEEDED' || i.action === 'MANUAL'));
        const before = new Map(runnable.map((i) => [i.id, i]));
        const res = await executeStep(runnable, adapters, execStore(), { now, ...(deps.budgetMs !== undefined ? { budgetMs: deps.budgetMs } : {}) });
        for (const it of res.items) {
          const was = before.get(it.id)!;
          if (it.state === was.state && it.error === was.error) continue;
          await repo.updatePlanItem(caseId, it);
          await audit('exec.item', caseId, { item: it.id, ref: `${it.ref.surface}:${it.ref.id}`, action: it.action, to: it.to ?? null, state: it.state, error: it.error ?? null });
        }
        if (res.done && held.size > 0) await audit('exec.held', caseId, { held: held.size });
        if (res.done) {
          await setFlow(caseId, { executedAt: iso() });
          await repo.updateCase(caseId, { step: 'verdict' });
          await audit('exec.finish', caseId, { verified: res.items.filter((i) => i.state === 'VERIFIED').length, failed: res.items.filter((i) => i.state === 'FAILED').length });
          const a = await analysed({ ...c, ...(await repo.getCase(caseId)) });
          if (a) await publishVerdict({ ...c, ...(await repo.getCase(caseId)) }, a.analysis);
        }
        return { done: res.done, items: await repo.listPlan(caseId) };
      });
    },

    /** Undo one verified item, or all of them in reverse order (§12.5). */
    async undo(caseId: string, itemId?: string) {
      const c = await mustCase(caseId);
      return withLock(caseId, async () => {
        const snapshot = await loadSnapshot(repo, caseId);
        const leaverActive = snapshot?.leaver.active ?? true;
        const items = (await repo.listPlan(caseId)).filter((i) => i.state === 'VERIFIED' && (!itemId || i.id === itemId)).sort((a, b) => b.order - a.order);
        const out: PlanItem[] = [];
        for (const it of items) {
          let next: PlanItem;
          try { next = await undoItem(it, deps.adapters, execStore(), leaverActive); } catch (e) { next = { ...it, error: `Undo failed: ${e instanceof Error ? e.message : String(e)}` }; }
          await repo.updatePlanItem(caseId, next);
          await audit('exec.undo', caseId, { item: it.id, action: it.action, state: next.state, error: next.error ?? null });
          out.push(next);
        }
        const a = await analysed(c);
        if (a) await publishVerdict({ ...c, ...(await repo.getCase(caseId)) }, a.analysis);
        return out;
      });
    },

    async tick(caseId: string, key: string, state: 'done' | 'na' | null, note?: string) {
      await mustCase(caseId);
      if (state === 'na' && !note?.trim()) throw new UserError('Say why it does not apply.');
      const ticks = (await repo.getKv<Record<string, ChecklistTick>>(`checklist:${caseId}`)) ?? {};
      if (state === null) delete ticks[key];
      else ticks[key] = { state, by: actor, at: iso(), ...(note?.trim() ? { note: note.trim() } : {}) };
      await repo.setKv(`checklist:${caseId}`, ticks);
      await audit('checklist.tick', caseId, { key, state, note: note ?? null });
      return ticks;
    },

    /** "I checked this surface by hand" (§9.8 rule 1). Needs a note; audited. */
    async attest(caseId: string, surface: SurfaceId, note: string | null) {
      await mustCase(caseId);
      const att = (await repo.getKv<Partial<Record<SurfaceId, Attestation>>>(`attest:${caseId}`)) ?? {};
      if (note === null) delete att[surface];
      else {
        if (!note.trim()) throw new UserError('Say what you checked.');
        att[surface] = { by: actor, at: iso(), note: note.trim() };
      }
      await repo.setKv(`attest:${caseId}`, att);
      await audit('coverage.attest', caseId, { surface, note });
      return att;
    },

    async refreshVerdict(caseId: string) {
      const c = await mustCase(caseId);
      const a = await analysed(c);
      if (!a) throw new UserError('Run the scan first.');
      await publishVerdict(c, a.analysis);
      return a.analysis.verdict;
    },

    /** FAILED -> APPROVED, e.g. after doing an assist step by hand. Already-applied items only re-verify. */
    async retryFailed(caseId: string) {
      await mustCase(caseId);
      const failed = (await repo.listPlan(caseId)).filter((i) => i.state === 'FAILED');
      for (const i of failed) {
        const { error: _e, ...rest } = i;
        await repo.updatePlanItem(caseId, { ...rest, state: 'APPROVED' });
      }
      await audit('exec.retry', caseId, { items: failed.length });
      return failed.length;
    },

    /** Publish (or update) the handover runbook page as the admin (plan §12.6). */
    async publishRunbook(caseId: string, spaceKey: string) {
      const c = await mustCase(caseId);
      await mustBeAnnounced(c, 'publishing the runbook (everyone who can see the space will see it)');
      const a = await analysed(c);
      if (!a) throw new UserError('Run the scan first.');
      if (!spaceKey.trim()) throw new UserError('Pick a space to publish in.');
      const st = await caseState(c);
      const today = iso().slice(0, 10);
      const input: Parameters<typeof buildRunbook>[0] = {
        snapshot: a.snapshot, analysis: a.analysis, items: st.planItems ?? [], date: today,
        caseOwnerName: nameOf(a.snapshot, actor), checklist: a.analysis.checklist, ticks: st.checklist ?? {}, attestations: st.attestations ?? {},
      };
      if (c.lastDay) input.lastDay = c.lastDay;
      const body = buildRunbook(input);
      const title = runbookTitle(c.leaverName, today);
      const prev = await repo.getKv<{ pageId: string; spaceKey: string; url?: string }>(`runbook:${caseId}`);
      let pageId: string;
      let webui: string | undefined;
      if (prev && prev.spaceKey === spaceKey) {
        const page = await http.json<{ version?: { number?: number }; status?: string }>('confluence', 'GET', p`/wiki/api/v2/pages/${prev.pageId}`);
        const r = await http.json<{ _links?: { webui?: string } }>('confluence', 'PUT', p`/wiki/api/v2/pages/${prev.pageId}`, {
          id: prev.pageId, status: 'current', title, body: { representation: 'storage', value: body },
          version: { number: (page.version?.number ?? 0) + 1, message: 'Updated by Loose Ends' },
        });
        pageId = prev.pageId;
        webui = r._links?.webui;
      } else {
        const found = await http.json<{ results?: Array<{ id: string }> }>('confluence', 'GET', p`/wiki/api/v2/spaces?keys=${spaceKey.trim()}`);
        const spaceId = found.results?.[0]?.id;
        if (!spaceId) throw new UserError(`No space with key ${spaceKey} that you can see.`);
        const r = await http.json<{ id: string; _links?: { webui?: string } }>('confluence', 'POST', '/wiki/api/v2/pages', {
          spaceId, status: 'current', title, body: { representation: 'storage', value: body },
        });
        pageId = String(r.id);
        webui = r._links?.webui;
        await http.json('confluence', 'POST', p`/wiki/rest/api/content/${pageId}/label`, [{ prefix: 'global', name: HANDOVER_LABEL }]);
      }
      const siteUrl = (await repo.getMeta<string>(caseId, 'siteUrl')) ?? deps.siteUrl;
      const url = webui ? `${siteUrl.replace(/\/$/, '')}/wiki${webui}` : `${siteUrl.replace(/\/$/, '')}/wiki/pages/viewpage.action?pageId=${pageId}`;
      await repo.setKv(`runbook:${caseId}`, { pageId, spaceKey, url });
      await audit('runbook.publish', caseId, { pageId, spaceKey, updated: !!prev && prev.spaceKey === spaceKey });
      return { pageId, url };
    },

    /** case.csv and audit.csv (plan §12.7), built server-side and shown for copying. */
    async exportCsv(caseId: string) {
      const c = await mustCase(caseId);
      const a = await analysed(c);
      if (!a) throw new UserError('Run the scan first.');
      const entries = await repo.listAudit(caseId);
      const meta: Record<string, ExecutionMeta> = {};
      for (const e of entries) {
        const pl = e.payload as { item?: string; state?: string } | undefined;
        if (e.type === 'exec.item' && pl?.item && pl.state === 'VERIFIED') meta[pl.item] = { verifiedAt: e.at, executedBy: nameOf(a.snapshot, e.actor) };
      }
      return { caseCsv: planCsv(await repo.listPlan(caseId), a.analysis, a.snapshot, meta), auditCsv: auditCsv(entries) };
    },

    /**
     * Automation scan from the browser (plan §13.2): only rule ids, names, scope, state and hit paths arrive;
     * the export file itself never leaves the admin's browser. A re-upload is compared with the last one.
     */
    async setAutomation(caseId: string, scan: AutomationScan | null) {
      const c = await mustCase(caseId);
      const prev = await repo.getKv<AutomationScan>(`automation:${caseId}`);
      if (scan === null) {
        await repo.deleteKv(`automation:${caseId}`);
        await audit('automation.clear', caseId, {});
      } else {
        const clean = sanitizeScan(scan);
        await repo.setKv(`automation:${caseId}`, clean);
        const cmp = prev ? compareScans(prev, clean) : undefined;
        await audit('automation.upload', caseId, { source: clean.source, ruleCount: clean.ruleCount, rules: clean.rules.length, resolvedSinceLast: cmp?.resolved.length ?? null });
        if (cmp) await repo.setKv(`automation:cmp:${caseId}`, { ...cmp, at: iso() });
        else await repo.deleteKv(`automation:cmp:${caseId}`);
      }
      const a = await analysed(c);
      if (a) await publishVerdict({ ...c, ...(await repo.getCase(caseId)) }, a.analysis);
      return { automation: await repo.getKv<AutomationScan>(`automation:${caseId}`), compare: await repo.getKv(`automation:cmp:${caseId}`) };
    },

    /** Let the ticket through the gate although the verdict is not READY (plan §16.4). Reason required; audited. */
    async overrideGate(caseId: string, reason: string | null) {
      const c = await mustCase(caseId);
      if (reason === null) await repo.deleteKv(`override:${caseId}`);
      else {
        if (!reason.trim()) throw new UserError('Say why the gate is overridden.');
        await repo.setKv(`override:${caseId}`, { by: actor, at: iso(), reason: reason.trim() } satisfies GateOverride);
      }
      await audit('gate.override', caseId, { reason });
      const a = await analysed(c);
      if (a) await publishVerdict(c, a.analysis);
      return repo.getKv<GateOverride>(`override:${caseId}`);
    },

    /** End confidential mode for a case: runbook, comments and walkthrough tasks become possible. Audited. */
    async announce(caseId: string) {
      const c = await mustCase(caseId);
      if (await announced(c)) return { by: actor, at: iso() };
      const a = { by: actor, at: iso() };
      await repo.setKv(`announce:${caseId}`, a);
      await audit('case.announce', caseId, {});
      return a;
    },

    /** The case linked to a ticket, for the issue panel. */
    async caseForTicket(ticketKey: string) {
      const c = (await repo.listCases()).find((x) => x.ticketKey === ticketKey);
      if (!c) return undefined;
      const a = await analysed(c);
      const items = await repo.listPlan(c.id);
      return {
        case: c,
        verdict: a?.analysis.verdict,
        headline: a?.analysis.headline,
        counts: {
          toFix: items.filter((i) => i.state === 'PLANNED' || i.state === 'APPROVED' || i.state === 'FAILED').length,
          done: items.filter((i) => i.state === 'VERIFIED').length,
          manual: items.filter((i) => i.action === 'MANUAL').length,
        },
        override: await repo.getKv<GateOverride>(`override:${c.id}`),
      };
    },

    /** Post a short status as a comment on the ticket (plan §16.2). */
    async postSummary(caseId: string) {
      const c = await mustCase(caseId);
      await mustBeAnnounced(c, 'posting on the ticket');
      if (!c.ticketKey) throw new UserError('This case has no ticket.');
      const a = await analysed(c);
      if (!a) throw new UserError('Run the scan first.');
      const items = await repo.listPlan(caseId);
      const text = `Loose Ends: ${a.analysis.verdict.value.replace('_', ' ')}. ${items.filter((i) => i.state === 'VERIFIED').length} moved and checked, `
        + `${a.analysis.headline.total} object(s) still flagged, ${a.analysis.checklist.length} checklist item(s). ${a.analysis.verdict.reasons[0]?.text ?? ''}`.trim();
      await http.json('jira', 'POST', p`/rest/api/3/issue/${c.ticketKey}/comment`, { body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } });
      await audit('ticket.comment', caseId, { ticketKey: c.ticketKey });
      return { text };
    },

    async auditLog(caseId?: string) {
      return repo.listAudit(caseId);
    },

    async verifyAudit() {
      return verifyChain(await repo.listAudit());
    },

    /** Incoming handovers (plan §16.3): rows decided for `me` in announced cases. Anyone may call it for themselves. */
    async incoming(me: string): Promise<IncomingCase[]> {
      const out: IncomingCase[] = [];
      for (const c of await repo.listCases()) {
        if (c.deletedAt || !(await announced(c))) continue;
        const mine = Object.entries(await decisions(c.id)).filter(([, d]) => (d.kind === 'TRANSFER' || d.kind === 'WALKTHROUGH') && d.to === me);
        if (mine.length === 0) continue;
        const a = await analysed(c);
        const rows = new Map((a?.analysis.rows ?? []).map((r) => [r.key, r]));
        const acc = await acceptances(c.id);
        const items: IncomingCase['items'] = [];
        for (const [rowKey, d] of mine) {
          const row = rows.get(rowKey);
          if (!row) continue;
          const why = row.suggestions.find((x) => x.accountId === me)?.reasons.map((r) => r.text) ?? [];
          const answer = acc[rowKey]?.to === me ? acc[rowKey] : undefined;
          items.push({ rowKey, title: row.title, url: row.url, why, kind: d.kind as 'TRANSFER' | 'WALKTHROUGH', ...(answer ? { answer } : {}) });
        }
        if (items.length > 0) out.push({ caseId: c.id, leaverName: c.leaverName, ...(c.lastDay ? { lastDay: c.lastDay } : {}), items });
      }
      return out;
    },

    /** The successor (the caller) accepts or declines one row; a decline needs a reason and goes back to the admin. */
    async respond(caseId: string, rowKey: string, state: 'accepted' | 'declined', reason?: string) {
      const c = await mustCase(caseId);
      if (c.deletedAt || !(await announced(c))) throw new UserError('This handover is not open.');
      const d = (await decisions(caseId))[rowKey];
      if (!d || !('to' in d) || d.to !== actor) throw new UserError('This item is not planned for you.');
      if (state === 'declined' && !reason?.trim()) throw new UserError('Say why you are declining.');
      const acc = await acceptances(caseId);
      acc[rowKey] = { to: actor, state, at: iso(), ...(reason?.trim() ? { reason: reason.trim().slice(0, 500) } : {}) };
      await repo.setKv(`accept:${caseId}`, acc);
      await audit(state === 'accepted' ? 'handover.accept' : 'handover.decline', caseId, { rowKey, ...(reason?.trim() ? { reason: reason.trim().slice(0, 500) } : {}) });
      return acc[rowKey]!;
    },

    /** User-picker custom fields, for the Settings "person leaving" picker (plain field metadata, no user data). */
    async userFieldOptions(): Promise<Array<{ id: string; name: string }>> {
      const all = await http.json<FieldDef[]>('jira', 'GET', '/rest/api/3/field');
      return all.filter(isUserPickerField).map((f) => ({ id: f.id, name: f.name })).sort((a, b) => a.name.localeCompare(b.name));
    },

    async saveSettings(patch: Partial<Settings>) {
      const cur = (await repo.getKv<Partial<Settings>>('settings')) ?? {};
      const next = { ...cur, ...patch };
      await repo.setKv('settings', next);
      await audit('settings', undefined, patch);
      return resolveSettings(next);
    },

    /** Leaver activity flag for undo warnings in the dry run table. */
    undoBlocked(item: PlanItem, leaverActive: boolean) {
      return UNDO_NEEDS_ACTIVE_LEAVER.includes(item.action) && !leaverActive;
    },
  };
}

export type CaseService = ReturnType<typeof caseService>;

/** The browser sends the scan; keep only the expected fields and sizes (never trust the payload). */
export function sanitizeScan(scan: AutomationScan): AutomationScan {
  const str = (v: unknown, n: number) => String(v ?? '').slice(0, n);
  const kinds = new Set(['actor', 'owner', 'assigns', 'notifies', 'condition', 'references']);
  const rules = (Array.isArray(scan?.rules) ? scan.rules : []).slice(0, MAX_AUTOMATION_RULES).map((r) => ({
    ruleId: str(r.ruleId, 64),
    name: str(r.name, 255),
    state: (r.state === 'ENABLED' || r.state === 'DISABLED' ? r.state : 'UNKNOWN') as AutomationScan['rules'][number]['state'],
    scope: str(r.scope, 255),
    hits: (Array.isArray(r.hits) ? r.hits : []).slice(0, 50).filter((h) => kinds.has(h.kind)).map((h) => ({ path: str(h.path, 300), kind: h.kind })),
  })).filter((r) => r.ruleId && r.hits.length > 0);
  return {
    source: scan?.source === 'DEMO' ? 'DEMO' : 'EXPORT',
    uploadedAt: str(scan?.uploadedAt, 32) || new Date().toISOString(),
    ruleCount: Math.max(0, Math.min(Number(scan?.ruleCount) || 0, 100_000)),
    rules,
    warnings: (Array.isArray(scan?.warnings) ? scan.warnings : []).slice(0, 10).map((w) => str(w, 300)),
  };
}
