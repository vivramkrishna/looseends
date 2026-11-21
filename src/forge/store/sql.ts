// Forge SQL repository (plan §14.1, adapted in DECISIONS D-030). The Db is injected so the module has
// no Forge import; forge/platform.ts passes @forge/sql.
import type { AuditEntry } from '../../shared/audit';
import type { OwnedObject, PlanItem } from '../../shared/types';
import { MIGRATIONS } from './migrations';
import { type CaseRow, type ExecutionRow, type JobRow, type Repo, SeqConflict } from './repo';

export interface Db {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string, params?: unknown[]): Promise<void>;
  migrate(migrations: ReadonlyArray<readonly [string, string]>): Promise<void>;
}

const isDuplicate = (e: unknown) => /duplicate entry/i.test(String((e as Error)?.message ?? e));
const json = (v: unknown) => JSON.stringify(v ?? null);
const parse = <T>(s: string | null | undefined): T => (s == null ? undefined : JSON.parse(s)) as T;
const bool = (v: unknown) => v === true || v === 1 || v === '1';
const opt = <T>(v: T | null | undefined): T | undefined => (v == null ? undefined : v);

interface CaseDb {
  id: string; leaver_id: string; leaver_name: string; manager_id: string | null; created_by: string; created_at: string;
  last_day: string | null; ticket_key: string | null; step: string; verdict: string | null; verdict_at: string | null;
  is_demo: number; deleted_at: string | null; mode?: string | null;
}

const CASE_COLS: Record<keyof Omit<CaseRow, 'id'>, string> = {
  leaverId: 'leaver_id', leaverName: 'leaver_name', managerId: 'manager_id', createdBy: 'created_by', createdAt: 'created_at',
  lastDay: 'last_day', ticketKey: 'ticket_key', step: 'step', verdict: 'verdict', verdictAt: 'verdict_at', isDemo: 'is_demo', deletedAt: 'deleted_at', mode: 'mode',
};

function caseFrom(r: CaseDb): CaseRow {
  const c: CaseRow = {
    id: r.id, leaverId: r.leaver_id, leaverName: r.leaver_name, createdBy: r.created_by, createdAt: r.created_at,
    step: r.step as CaseRow['step'], isDemo: bool(r.is_demo),
  };
  const set = <K extends keyof CaseRow>(k: K, v: CaseRow[K] | null) => { if (v != null) c[k] = v; };
  set('managerId', r.manager_id); set('lastDay', r.last_day); set('ticketKey', r.ticket_key);
  set('verdict', r.verdict); set('verdictAt', r.verdict_at); set('deletedAt', r.deleted_at);
  if (r.mode === 'rescue' || r.mode === 'role-change') c.mode = r.mode;
  return c;
}

const chunks = <T>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

export function sqlRepo(db: Db): Repo {
  return {
    migrate: () => db.migrate(MIGRATIONS),

    async insertCase(c) {
      await db.exec(
        'INSERT INTO cases (id, leaver_id, leaver_name, manager_id, created_by, created_at, last_day, ticket_key, step, verdict, verdict_at, is_demo, deleted_at, mode) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [c.id, c.leaverId, c.leaverName, c.managerId ?? null, c.createdBy, c.createdAt, c.lastDay ?? null, c.ticketKey ?? null, c.step, c.verdict ?? null, c.verdictAt ?? null, c.isDemo ? 1 : 0, c.deletedAt ?? null, c.mode ?? 'offboard'],
      );
    },
    async getCase(id) {
      const rows = await db.query<CaseDb>('SELECT * FROM cases WHERE id = ?', [id]);
      return rows[0] ? caseFrom(rows[0]) : undefined;
    },
    async listCases() {
      return (await db.query<CaseDb>('SELECT * FROM cases WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200')).map(caseFrom);
    },
    async updateCase(id, patch) {
      const entries = Object.entries(patch) as Array<[keyof typeof CASE_COLS, unknown]>;
      if (entries.length === 0) return;
      const sets = entries.map(([k]) => `${CASE_COLS[k]} = ?`).join(', ');
      const vals = entries.map(([k, v]) => (k === 'isDemo' ? (v ? 1 : 0) : v ?? null));
      await db.exec(`UPDATE cases SET ${sets} WHERE id = ?`, [...vals, id]);
    },

    async replaceJobs(caseId, jobs) {
      await db.exec('DELETE FROM scan_jobs WHERE case_id = ?', [caseId]);
      for (const part of chunks(jobs, 50)) {
        await db.exec(
          `INSERT INTO scan_jobs (id, case_id, kind, ord, cursor_json, state, attempts, updated_at) VALUES ${part.map(() => '(?,?,?,?,?,?,?,?)').join(',')}`,
          part.flatMap((j) => [j.id, caseId, j.kind, j.ord, json(j.cursor), j.state, j.attempts, j.updatedAt]),
        );
      }
    },
    async listJobs(caseId) {
      const rows = await db.query<{ id: string; case_id: string; kind: string; ord: number; cursor_json: string; state: string; attempts: number; updated_at: string }>(
        'SELECT * FROM scan_jobs WHERE case_id = ? ORDER BY ord', [caseId]);
      return rows.map((r) => {
        const j: JobRow = { id: r.id, caseId: r.case_id, kind: r.kind, ord: Number(r.ord), state: r.state as JobRow['state'], attempts: Number(r.attempts), updatedAt: r.updated_at };
        const cursor = parse<unknown>(r.cursor_json);
        if (cursor != null) j.cursor = cursor;
        return j;
      });
    },
    async updateJob(j) {
      await db.exec('UPDATE scan_jobs SET cursor_json = ?, state = ?, attempts = ?, updated_at = ? WHERE id = ? AND case_id = ?',
        [json(j.cursor), j.state, j.attempts, j.updatedAt, j.id, j.caseId]);
    },

    async putObjects(caseId, objects) {
      for (const part of chunks(objects, 25)) {
        await db.exec(
          `INSERT INTO snapshot_objects (case_id, ref, surface, json) VALUES ${part.map(() => '(?,?,?,?)').join(',')} ON DUPLICATE KEY UPDATE json = VALUES(json)`,
          part.flatMap((o) => [caseId, `${o.ref.surface}:${o.ref.id}`, o.ref.surface, JSON.stringify(o)]),
        );
      }
    },
    async listObjects(caseId, surface) {
      const rows = surface
        ? await db.query<{ json: string }>('SELECT json FROM snapshot_objects WHERE case_id = ? AND surface = ? ORDER BY ref', [caseId, surface])
        : await db.query<{ json: string }>('SELECT json FROM snapshot_objects WHERE case_id = ? ORDER BY ref', [caseId]);
      return rows.map((r) => parse<OwnedObject>(r.json));
    },
    async putMeta(caseId, k, value) {
      await db.exec('INSERT INTO snapshot_meta (case_id, k, json) VALUES (?,?,?) ON DUPLICATE KEY UPDATE json = VALUES(json)', [caseId, k, json(value)]);
    },
    async getMeta<T>(caseId: string, k: string) {
      const rows = await db.query<{ json: string }>('SELECT json FROM snapshot_meta WHERE case_id = ? AND k = ?', [caseId, k]);
      return rows[0] ? parse<T>(rows[0].json) : undefined;
    },
    async listMeta(caseId, prefix) {
      const rows = await db.query<{ k: string; json: string }>('SELECT k, json FROM snapshot_meta WHERE case_id = ? AND k LIKE ? ORDER BY k', [caseId, `${prefix}%`]);
      return rows.map((r) => ({ k: r.k, value: parse<unknown>(r.json) }));
    },
    async clearSnapshot(caseId) {
      await db.exec('DELETE FROM snapshot_objects WHERE case_id = ?', [caseId]);
      await db.exec('DELETE FROM snapshot_meta WHERE case_id = ?', [caseId]);
    },

    async replacePlan(caseId, items) {
      await db.exec('DELETE FROM plan_items WHERE case_id = ?', [caseId]);
      for (const part of chunks(items, 25)) {
        await db.exec(
          `INSERT INTO plan_items (id, case_id, ord, state, to_id, json, updated_at) VALUES ${part.map(() => '(?,?,?,?,?,?,?)').join(',')}`,
          part.flatMap((i) => [i.id, caseId, i.order, i.state, i.to ?? null, JSON.stringify(i), new Date().toISOString()]),
        );
      }
    },
    async listPlan(caseId) {
      return (await db.query<{ json: string }>('SELECT json FROM plan_items WHERE case_id = ? ORDER BY ord', [caseId])).map((r) => parse<PlanItem>(r.json));
    },
    async updatePlanItem(caseId, item) {
      await db.exec('UPDATE plan_items SET state = ?, json = ?, updated_at = ? WHERE id = ? AND case_id = ?',
        [item.state, JSON.stringify(item), new Date().toISOString(), item.id, caseId]);
    },

    async recordExecution(r) {
      await db.exec('INSERT INTO executions (plan_item_id, phase, at, ok, detail) VALUES (?,?,?,?,?)', [r.planItemId, r.phase, r.at, r.ok ? 1 : 0, r.detail ?? null]);
    },
    async hasApplied(id) {
      const rows = await db.query<{ n: number | string }>("SELECT COUNT(*) AS n FROM executions WHERE plan_item_id = ? AND phase = 'apply' AND ok = 1", [id]);
      return Number(rows[0]?.n ?? 0) > 0;
    },
    async listExecutions(ids) {
      if (ids.length === 0) return [];
      const rows = await db.query<{ plan_item_id: string; phase: string; at: string; ok: number; detail: string | null }>(
        `SELECT * FROM executions WHERE plan_item_id IN (${ids.map(() => '?').join(',')}) ORDER BY at`, ids);
      return rows.map((r) => {
        const e: ExecutionRow = { planItemId: r.plan_item_id, phase: r.phase as ExecutionRow['phase'], at: r.at, ok: bool(r.ok) };
        const d = opt(r.detail);
        if (d !== undefined) e.detail = d;
        return e;
      });
    },
    async clearExecutions(id) {
      await db.exec('DELETE FROM executions WHERE plan_item_id = ?', [id]);
    },

    async lastAudit() {
      const rows = await db.query<AuditDb>('SELECT * FROM audit_log ORDER BY seq DESC LIMIT 1');
      return rows[0] ? auditFrom(rows[0]) : undefined;
    },
    async insertAudit(e) {
      try {
        await db.exec('INSERT INTO audit_log (seq, at, actor, case_id, type, payload, payload_hash, prev_hash, hash) VALUES (?,?,?,?,?,?,?,?,?)',
          [e.seq, e.at, e.actor, e.caseId ?? null, e.type, JSON.stringify(e.payload), e.payloadHash, e.prevHash, e.hash]);
      } catch (err) {
        if (isDuplicate(err)) throw new SeqConflict();
        throw err;
      }
    },
    async listAudit(caseId) {
      const rows = caseId
        ? await db.query<AuditDb>('SELECT * FROM audit_log WHERE case_id = ? ORDER BY seq', [caseId])
        : await db.query<AuditDb>('SELECT * FROM audit_log ORDER BY seq');
      return rows.map(auditFrom);
    },

    async purgeAudit(caseId) {
      await db.exec('UPDATE audit_log SET payload = ? WHERE case_id = ?', [JSON.stringify({ purged: true }), caseId]);
    },

    async getKv<T>(k: string) {
      const rows = await db.query<{ v: string }>('SELECT v FROM kv WHERE k = ?', [k]);
      return rows[0] ? parse<T>(rows[0].v) : undefined;
    },
    async setKv(k, value) {
      await db.exec('INSERT INTO kv (k, v, updated_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE v = VALUES(v), updated_at = VALUES(updated_at)', [k, json(value), new Date().toISOString()]);
    },
    async deleteKv(k) {
      await db.exec('DELETE FROM kv WHERE k = ?', [k]);
    },
    async tryLock(k, owner, ttlMs, now) {
      // Assignments run left to right; both test the row as it was, plus "it is already mine".
      await db.exec(
        'INSERT INTO locks (k, owner, expires_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE owner = IF(expires_at < ? OR owner = ?, VALUES(owner), owner), expires_at = IF(owner = ?, VALUES(expires_at), expires_at)',
        [k, owner, now + ttlMs, now, owner, owner]);
      return (await db.query<{ owner: string }>('SELECT owner FROM locks WHERE k = ?', [k]))[0]?.owner === owner;
    },
    async unlock(k, owner) {
      await db.exec('DELETE FROM locks WHERE k = ? AND owner = ?', [k, owner]);
    },
  };
}

interface AuditDb {
  seq: number; at: string; actor: string; case_id: string | null; type: string; payload: string; payload_hash: string; prev_hash: string; hash: string;
}

function auditFrom(r: AuditDb): AuditEntry {
  const e: AuditEntry = {
    seq: Number(r.seq), at: r.at, actor: r.actor, type: r.type, payload: parse<unknown>(r.payload),
    payloadHash: r.payload_hash, prevHash: r.prev_hash, hash: r.hash,
  };
  if (r.case_id != null) e.caseId = r.case_id;
  return e;
}
