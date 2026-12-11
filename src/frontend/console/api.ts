// Typed resolver calls. Resolvers return `{ error }` instead of throwing; this turns it back into an Error.
import { invoke } from '@forge/bridge';
import type { AuditEntry, ChainCheck } from '../../shared/audit';
import type {
  Analysis, Attestation, AutomationScan, ChecklistTick, Coverage, Person, PlanItem, Reason, RowDecision, Settings, SurfaceId,
} from '../../shared/types';
import type { CaseRow } from '../../forge/store/repo';
import type { ContinuityState } from '../../forge/continuity';
import type { GuideStep } from '../../forge/guide';
import type { Acceptance, CaseFlow, DryRun, GateOverride } from '../../forge/service';
import type { JobProgress, StepResult } from '../../forge/steps';
import type { Expected, SeedState } from '../../forge/seed';
import type { SweepState } from '../../forge/sweep';

export async function call<T>(key: string, payload?: Record<string, unknown>): Promise<T> {
  const r = (await invoke(key, payload)) as T & { error?: string };
  if (r && typeof r === 'object' && 'error' in r && r.error) throw new Error(r.error);
  return r;
}

export type Busy = { busy: true };
export const isBusy = (r: unknown): r is Busy => !!r && typeof r === 'object' && 'busy' in r;

export interface CaseView {
  case: CaseRow;
  flow: CaseFlow;
  progress: JobProgress[];
  snapshot?: { takenAt: string; siteUrl: string; leaver: Person; people: Record<string, Person>; coverage: Coverage[] };
  analysis?: Analysis;
  decisions: Record<string, RowDecision>;
  plan: PlanItem[];
  planBlocked: Array<{ rowKey: string; reason: string }>;
  dryRun?: DryRun;
  checklist: Record<string, ChecklistTick>;
  attestations: Partial<Record<SurfaceId, Attestation>>;
  activityNote?: string;
  runbook?: { pageId: string; spaceKey: string; url?: string };
  runbookSpaceDefault?: string;
  scope?: { projects: string[]; spaces: string[] };
  acceptances?: Record<string, Acceptance>;
  automation?: AutomationScan;
  automationCompare?: { resolved: Array<{ ruleId: string; kind: string }>; remaining: Array<{ ruleId: string; kind: string }>; at: string };
  override?: GateOverride;
  announced: boolean;
  graph?: { ok: boolean; reason?: string };
}

export interface GraphTest { ok: boolean; at: string; detail: string }
export interface InitData { me: string; settings: Settings; seed?: SeedState; seedComplete: boolean; seedCaseId?: string; graphTest?: GraphTest; sweepRan?: boolean; guide?: { steps: GuideStep[]; prompt: string; ticketKey?: string; gateOn?: boolean } }
export interface LiveCheck { rows: Array<Expected & { found: boolean; moved: boolean }>; extra: Array<{ surface: SurfaceId; id: string; title: string; mode: string }>; foundCount: number; movedCount: number; expectedCount: number; coverage: Coverage[] }

export const api = {
  init: () => call<InitData>('app.init'),
  listCases: () => call<{ cases: CaseRow[] }>('cases.list'),
  createCase: (p: { leaverId: string; lastDay?: string; managerId?: string; ticketKey?: string; mode?: 'offboard' | 'rescue' | 'role-change'; scope?: { projects?: string[]; spaces?: string[] } }) => call<{ case: CaseRow }>('case.create', p),
  sweepView: () => call<{ last?: SweepState; running?: SweepState }>('sweep.view'),
  sweepStart: () => call<{ running: SweepState }>('sweep.start'),
  sweepStep: () => call<{ running?: SweepState; done: boolean }>('sweep.step'),
  deleteCase: (caseId: string) => call<{ ok: true }>('case.delete', { caseId }),
  announce: (caseId: string) => call<{ announced: { by: string; at: string } }>('case.announce', { caseId }),
  view: (caseId: string) => call<CaseView>('case.view', { caseId }),
  scanStart: (caseId: string) => call<{ started: true } | Busy>('scan.start', { caseId }),
  scanStep: (caseId: string) => call<StepResult | Busy>('scan.step', { caseId }),
  setDecision: (caseId: string, rowKey: string, decision: RowDecision | null) => call<{ decisions: Record<string, RowDecision> }>('decision.set', { caseId, rowKey, decision }),
  setDecisions: (caseId: string, rowKeys: string[], decision: RowDecision | null) => call<{ decisions: Record<string, RowDecision> }>('decision.bulk', { caseId, rowKeys, decision }),
  simulate: (caseId: string) => call<{ rows: number }>('decision.simulate', { caseId }),
  buildPlan: (caseId: string) => call<{ items: PlanItem[]; blocked: Array<{ rowKey: string; reason: string }> }>('plan.build', { caseId }),
  approve: (caseId: string) => call<{ items: PlanItem[] }>('plan.approve', { caseId }),
  dryRun: (caseId: string) => call<DryRun | Busy>('plan.dryRun', { caseId }),
  execute: (caseId: string) => call<{ done: boolean; items: PlanItem[] } | Busy>('plan.execute', { caseId }),
  undo: (caseId: string, itemId?: string) => call<PlanItem[] | Busy>('plan.undo', itemId ? { caseId, itemId } : { caseId }),
  setAutomation: (caseId: string, scan: AutomationScan | null) => call<{ automation?: AutomationScan }>('automation.set', { caseId, scan }),
  overrideGate: (caseId: string, reason: string | null) => call<{ override?: GateOverride }>('gate.override', { caseId, reason }),
  retry: (caseId: string) => call<{ retried: number }>('plan.retry', { caseId }),
  publishRunbook: (caseId: string, spaceKey: string) => call<{ pageId: string; url: string }>('runbook.publish', { caseId, spaceKey }),
  csv: (caseId: string) => call<{ caseCsv: string; auditCsv: string }>('case.csv', { caseId }),
  tick: (caseId: string, key: string, state: 'done' | 'na' | null, note?: string) => call<{ checklist: Record<string, ChecklistTick> }>('checklist.tick', { caseId, key, state, ...(note ? { note } : {}) }),
  attest: (caseId: string, surface: SurfaceId, note: string | null) => call<{ attestations: Record<string, Attestation> }>('coverage.attest', { caseId, surface, note }),
  refreshVerdict: (caseId: string) => call<{ verdict: { value: string; reasons: Reason[] } }>('verdict.refresh', { caseId }),
  audit: (caseId?: string) => call<{ entries: AuditEntry[] }>('audit.list', caseId ? { caseId } : {}),
  verifyAudit: () => call<ChainCheck>('audit.verify'),
  continuityView: () => call<{ state?: ContinuityState }>('continuity.view'),
  continuityStart: (projectKey: string) => call<{ state: ContinuityState }>('continuity.start', { projectKey }),
  continuityStep: () => call<{ state?: ContinuityState }>('continuity.step'),
  graphTest: () => call<{ status: GraphTest }>('graph.test'),
  userFields: () => call<{ fields: Array<{ id: string; name: string }> }>('settings.userFields'),
  saveSettings: (s: Partial<Settings>) => call<{ settings: Settings }>('settings.save', s as Record<string, unknown>),
  seedStep: () => call<{ seed: SeedState; caseId?: string }>('seed.step'),
  seedRemove: () => call<{ done: boolean; log: string[] }>('seed.remove'),
  seedCheck: () => call<LiveCheck>('seed.check'),
  addGate: () => call<{ result: 'added' | 'present'; workflow: string; transitions: string[] }>('guide.addGate'),
};

/** Run a step call until it reports done, waiting briefly when another tab holds the lock. */
export async function loop<T>(step: () => Promise<T | Busy>, isDone: (r: T) => boolean, onProgress: (r: T) => void, max = 200): Promise<T | undefined> {
  let last: T | undefined;
  for (let i = 0; i < max; i++) {
    const r = await step();
    if (isBusy(r)) { await new Promise((res) => setTimeout(res, 1500)); continue; }
    last = r;
    onProgress(r);
    if (isDone(r)) return r;
  }
  return last;
}
