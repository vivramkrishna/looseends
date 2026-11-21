// In-memory Repo: tests, and the throwaway quick scans behind the Rovo actions. Same contract as store/sql.ts.
import type { AuditEntry } from '../../shared/audit';
import type { OwnedObject, PlanItem } from '../../shared/types';
import { type CaseRow, type ExecutionRow, type JobRow, type Repo, SeqConflict } from './repo';

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

export function memoryRepo(): Repo & { dump(): Record<string, unknown> } {
  const cases = new Map<string, CaseRow>();
  const jobs = new Map<string, JobRow[]>();
  const objects = new Map<string, Map<string, OwnedObject>>();
  const meta = new Map<string, Map<string, unknown>>();
  const plans = new Map<string, PlanItem[]>();
  const execs: ExecutionRow[] = [];
  const audit: AuditEntry[] = [];
  const kv = new Map<string, unknown>();
  const locks = new Map<string, { owner: string; expires: number }>();
  return {
    dump: () => ({ cases, jobs, objects, meta, plans, execs, audit, kv }),
    async migrate() {},
    async insertCase(c) { cases.set(c.id, clone(c)); },
    async getCase(id) { return clone(cases.get(id)); },
    async listCases() { return [...cases.values()].filter((c) => !c.deletedAt).map(clone).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); },
    async updateCase(id, patch) {
      const c = cases.get(id);
      if (!c) return;
      const next = { ...c, ...clone(patch) } as CaseRow & Record<string, unknown>;
      for (const [k, v] of Object.entries(patch)) if (v === undefined) delete next[k];
      cases.set(id, next);
    },
    async replaceJobs(caseId, list) { jobs.set(caseId, clone(list)); },
    async listJobs(caseId) { return clone([...(jobs.get(caseId) ?? [])].sort((a, b) => a.ord - b.ord)); },
    async updateJob(j) {
      const list = jobs.get(j.caseId) ?? [];
      jobs.set(j.caseId, list.map((x) => (x.id === j.id ? clone(j) : x)));
    },
    async putObjects(caseId, list) {
      const m = objects.get(caseId) ?? new Map();
      for (const o of list) m.set(`${o.ref.surface}:${o.ref.id}`, clone(o));
      objects.set(caseId, m);
    },
    async listObjects(caseId, surface) {
      return clone([...(objects.get(caseId)?.entries() ?? [])].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, o]) => o).filter((o) => !surface || o.ref.surface === surface));
    },
    async putMeta(caseId, k, value) {
      const m = meta.get(caseId) ?? new Map();
      m.set(k, clone(value));
      meta.set(caseId, m);
    },
    async getMeta<T>(caseId: string, k: string) { return clone(meta.get(caseId)?.get(k)) as T | undefined; },
    async listMeta(caseId, prefix) {
      return [...(meta.get(caseId)?.entries() ?? [])].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, value]) => ({ k, value: clone(value) }));
    },
    async clearSnapshot(caseId) { objects.delete(caseId); meta.delete(caseId); },
    async replacePlan(caseId, items) { plans.set(caseId, clone(items)); },
    async listPlan(caseId) { return clone([...(plans.get(caseId) ?? [])].sort((a, b) => a.order - b.order)); },
    async updatePlanItem(caseId, item) { plans.set(caseId, (plans.get(caseId) ?? []).map((p) => (p.id === item.id ? clone(item) : p))); },
    async recordExecution(r) { execs.push(clone(r)); },
    async hasApplied(id) { return execs.some((e) => e.planItemId === id && e.phase === 'apply' && e.ok); },
    async listExecutions(ids) { return clone(execs.filter((e) => ids.includes(e.planItemId))); },
    async clearExecutions(id) { for (let i = execs.length - 1; i >= 0; i--) if (execs[i]!.planItemId === id) execs.splice(i, 1); },
    async lastAudit() { return clone(audit[audit.length - 1]); },
    async insertAudit(e) {
      if (audit.some((a) => a.seq === e.seq)) throw new SeqConflict();
      audit.push(clone(e));
    },
    async listAudit(caseId) { return clone(audit.filter((a) => !caseId || a.caseId === caseId)); },
    async purgeAudit(caseId) { for (const a of audit) if (a.caseId === caseId) a.payload = { purged: true }; },
    async getKv<T>(k: string) { return clone(kv.get(k)) as T | undefined; },
    async setKv(k, v) { kv.set(k, clone(v)); },
    async deleteKv(k) { kv.delete(k); },
    async tryLock(k, owner, ttl, now) {
      const l = locks.get(k);
      if (l && l.owner !== owner && l.expires >= now) return false;
      locks.set(k, { owner, expires: now + ttl });
      return true;
    },
    async unlock(k, owner) { if (locks.get(k)?.owner === owner) locks.delete(k); },
  };
}
