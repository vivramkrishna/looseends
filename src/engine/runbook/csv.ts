// CSV exports (plan §12.7): UTF-8 with BOM, RFC 4180 quoting, formula-injection guard.
import type { Analysis, OrgSnapshot, PlanItem } from '../../shared/types';
import type { AuditEntry } from '../../shared/audit';
import { canonicalJson } from '../../shared/canonical';
import { nameOf, refKey } from '../util';

export const BOM = '\uFEFF';

export function csvCell(value: unknown): string {
  let s = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // spreadsheet formula injection
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return BOM + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export interface ExecutionMeta { verifiedAt?: string; executedBy?: string }

export function planCsv(items: PlanItem[], analysis: Analysis, snapshot: OrgSnapshot, meta: Record<string, ExecutionMeta> = {}): string {
  const header = ['surface', 'object_id', 'title', 'url', 'action', 'from_name', 'to_name', 'state', 'verified_at', 'executed_by', 'reason'];
  const rows = [...items].sort((a, b) => a.order - b.order).map((p) => {
    const row = analysis.rows.find((r) => r.key === refKey(p.ref));
    const obj = snapshot.objects.find((o) => refKey(o.ref) === refKey(p.ref));
    const m = meta[p.id] ?? {};
    return [p.ref.surface, p.ref.id, row?.title ?? obj?.title ?? p.title ?? '', row?.url ?? obj?.url ?? p.url ?? '', p.detail ? `${p.action}:${p.detail}` : p.action,
      p.from ? nameOf(snapshot, p.from) : '', p.to ? nameOf(snapshot, p.to) : '', p.state, m.verifiedAt ?? '', m.executedBy ?? '', p.reason ?? p.error ?? ''];
  });
  return toCsv(header, rows);
}

export function auditCsv(entries: AuditEntry[]): string {
  const header = ['seq', 'at', 'actor', 'case_id', 'type', 'payload', 'payload_hash', 'prev_hash', 'hash'];
  return toCsv(header, [...entries].sort((a, b) => a.seq - b.seq).map((e) => [e.seq, e.at, e.actor, e.caseId ?? '', e.type, canonicalJson(e.payload), e.payloadHash, e.prevHash, e.hash]));
}
