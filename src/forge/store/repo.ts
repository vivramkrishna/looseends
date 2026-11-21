// Storage interface (plan §14). The SQL implementation is store/sql.ts; tests use an in-memory one.
// Timestamps are ISO strings (DECISIONS D-030).
import type { AuditEntry } from '../../shared/audit';
import type { OwnedObject, PlanItem } from '../../shared/types';

export type CaseStep = 'scan' | 'impact' | 'successors' | 'approve' | 'dryrun' | 'execute' | 'verdict';

export interface CaseRow {
  id: string;
  leaverId: string;
  leaverName: string;
  managerId?: string;
  createdBy: string;
  createdAt: string;
  lastDay?: string;
  ticketKey?: string;
  step: CaseStep;
  verdict?: string;
  verdictAt?: string;
  isDemo: boolean;
  deletedAt?: string;
  /** offboard (default) or rescue: the person has already left (found by the orphan sweep). */
  mode?: 'offboard' | 'rescue' | 'role-change';
}

export type JobState = 'pending' | 'running' | 'done' | 'failed';

export interface JobRow {
  id: string;
  caseId: string;
  kind: string; // a surface id, or 'people' / 'activity' / 'leaver'
  ord: number;
  cursor?: unknown;
  state: JobState;
  attempts: number;
  updatedAt: string;
}

export type ExecPhase = 'precheck' | 'apply' | 'verify' | 'undo';

export interface ExecutionRow {
  planItemId: string;
  phase: ExecPhase;
  at: string;
  ok: boolean;
  detail?: string;
}

export class SeqConflict extends Error {
  constructor() { super('audit sequence taken'); }
}

export interface Repo {
  migrate(): Promise<void>;

  insertCase(c: CaseRow): Promise<void>;
  getCase(id: string): Promise<CaseRow | undefined>;
  listCases(): Promise<CaseRow[]>;
  updateCase(id: string, patch: Partial<Omit<CaseRow, 'id'>>): Promise<void>;

  replaceJobs(caseId: string, jobs: JobRow[]): Promise<void>;
  listJobs(caseId: string): Promise<JobRow[]>;
  updateJob(job: JobRow): Promise<void>;

  putObjects(caseId: string, objects: OwnedObject[]): Promise<void>;
  listObjects(caseId: string, surface?: string): Promise<OwnedObject[]>;
  putMeta(caseId: string, k: string, value: unknown): Promise<void>;
  getMeta<T>(caseId: string, k: string): Promise<T | undefined>;
  listMeta(caseId: string, prefix: string): Promise<Array<{ k: string; value: unknown }>>;
  clearSnapshot(caseId: string): Promise<void>;

  replacePlan(caseId: string, items: PlanItem[]): Promise<void>;
  listPlan(caseId: string): Promise<PlanItem[]>;
  updatePlanItem(caseId: string, item: PlanItem): Promise<void>;

  recordExecution(row: ExecutionRow): Promise<void>;
  hasApplied(planItemId: string): Promise<boolean>;
  listExecutions(planItemIds: string[]): Promise<ExecutionRow[]>;
  clearExecutions(planItemId: string): Promise<void>;

  lastAudit(): Promise<AuditEntry | undefined>;
  /** Throws SeqConflict when the seq is already taken (another writer won the race). */
  insertAudit(entry: AuditEntry): Promise<void>;
  listAudit(caseId?: string): Promise<AuditEntry[]>;
  /** Replace a case's audit payloads with {purged: true}; hashes stay, so the chain still verifies. */
  purgeAudit(caseId: string): Promise<void>;

  getKv<T>(k: string): Promise<T | undefined>;
  setKv(k: string, value: unknown): Promise<void>;
  deleteKv(k: string): Promise<void>;
  /** Take a lock if it is free or expired. */
  tryLock(k: string, owner: string, ttlMs: number, now: number): Promise<boolean>;
  unlock(k: string, owner: string): Promise<void>;
}
