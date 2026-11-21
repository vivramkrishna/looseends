// Plan builder (plan §9.7): row decisions -> ordered, idempotent PlanItems.
import type {
  ActionType, Analysis, ObjectRef, OrgSnapshot, OwnedObject, PlanItem, Row, RowDecision, Settings,
} from '../shared/types';
import { sha256 } from '../shared/hash';
import { normalize } from './normalize';
import { bestEligible, eligibility, type SuccessorCtx, type Target } from './successors';
import { cmpStr, isHumanActive, refKey, TIER_RANK } from './util';

export const ACTION_RANK: Record<ActionType, number> = {
  ROLE_ACTOR_ADD: 1, SPACE_ADMIN_ADD: 1, PERMISSION_GRANT_ADD: 1,
  PAGE_RESTRICTION_ADD: 2,
  FILTER_OWNER: 3,
  DASHBOARD_OWNER: 4,
  PROJECT_LEAD: 5, COMPONENT_LEAD: 5,
  PAGE_OWNER: 6,
  ISSUE_ASSIGNEE: 7, USER_FIELD: 7,
  KNOWLEDGE_TASK: 8,
  MANUAL: 9, KEEP: 9, NOT_NEEDED: 9,
};

export const WRITE_ACTIONS: readonly ActionType[] = [
  'FILTER_OWNER', 'DASHBOARD_OWNER', 'PROJECT_LEAD', 'COMPONENT_LEAD', 'ISSUE_ASSIGNEE', 'USER_FIELD',
  'ROLE_ACTOR_ADD', 'PERMISSION_GRANT_ADD', 'PAGE_OWNER', 'PAGE_RESTRICTION_ADD', 'SPACE_ADMIN_ADD',
];
const WIDENS_ACCESS: readonly ActionType[] = ['ROLE_ACTOR_ADD', 'PERMISSION_GRANT_ADD', 'PAGE_RESTRICTION_ADD', 'SPACE_ADMIN_ADD'];
const PAGE_ACTIONS: readonly ActionType[] = ['PAGE_OWNER', 'PAGE_RESTRICTION_ADD'];

export function planItemId(caseId: string, ref: ObjectRef, action: ActionType, detail: string | undefined, to: string | undefined): string {
  return sha256([caseId, refKey(ref), action, detail ?? '', to ?? ''].join('|'));
}

export interface PlanInput {
  caseId: string;
  snapshot: OrgSnapshot;
  analysis: Analysis;
  settings: Settings;
  decisions?: Record<string, RowDecision>;
  managerId?: string;
  existing?: PlanItem[];
}

export interface PlanResult {
  items: PlanItem[];
  blocked: Array<{ rowKey: string; reason: string }>;
}

export function defaultDecision(row: Row, managerId?: string): RowDecision | undefined {
  const best = bestEligible(row.suggestions);
  switch (row.defaultDecision) {
    case 'TRANSFER': return best ? { kind: 'TRANSFER', to: best.accountId, by: 'engine' } : undefined;
    case 'WALKTHROUGH': {
      const to = best?.accountId ?? managerId;
      return to ? { kind: 'WALKTHROUGH', to, by: 'engine' } : { kind: 'WALKTHROUGH', by: 'engine' };
    }
    default: return undefined;
  }
}

function targetOf(row: Row, byKey: Map<string, OwnedObject>): Target {
  const obj = byKey.get(row.key);
  const related = row.findings.map((f) => byKey.get(f.refKey)).filter((o): o is OwnedObject => !!o && o !== obj);
  const t: Target = { key: row.key, related: [...new Map(related.map((o) => [refKey(o.ref), o])).values()], actions: row.actions.map((a) => a.action) };
  if (obj) t.obj = obj;
  return t;
}

export function buildPlan(input: PlanInput): PlanResult {
  const { caseId, snapshot, analysis, settings } = input;
  const leaver = snapshot.leaver.accountId;
  const idx = normalize(snapshot);
  const sctx: SuccessorCtx = { snapshot, idx, settings };
  if (input.managerId) sctx.managerId = input.managerId;
  const findingsByKey = new Map<string, Analysis['findings']>();
  for (const f of analysis.findings) {
    const k = refKey(f.ref);
    findingsByKey.set(k, [...(findingsByKey.get(k) ?? []), f]);
  }

  const items = new Map<string, Omit<PlanItem, 'order'>>();
  const blocked: PlanResult['blocked'] = [];
  const add = (ref: ObjectRef, action: ActionType, decidedBy: string, opts: { detail?: string; to?: string; reason?: string; warnings?: string[] } = {}) => {
    const id = planItemId(caseId, ref, action, opts.detail, opts.to);
    if (items.has(id)) return;
    const item: Omit<PlanItem, 'order'> = { id, ref, action, decidedBy, state: 'PLANNED' };
    if (opts.detail !== undefined) item.detail = opts.detail;
    if (WRITE_ACTIONS.includes(action) || action === 'KNOWLEDGE_TASK') item.from = leaver;
    if (opts.to !== undefined) item.to = opts.to;
    if (opts.reason !== undefined) item.reason = opts.reason;
    if (opts.warnings && opts.warnings.length > 0) item.warnings = opts.warnings;
    items.set(id, item);
  };

  for (const row of [...analysis.rows].sort((a, b) => cmpStr(a.key, b.key))) {
    const decision = input.decisions?.[row.key] ?? defaultDecision(row, input.managerId);
    const writes = row.actions.filter((a) => WRITE_ACTIONS.includes(a.action));
    const manual = row.actions.filter((a) => a.action === 'MANUAL');
    const rowFindings = row.findings.flatMap((rf) => (findingsByKey.get(rf.refKey) ?? []).filter((f) => f.mode === rf.mode && f.surface === rf.surface));
    const hasHighKnowledge = rowFindings.some((f) => f.mode === 'KNOWLEDGE' && TIER_RANK[f.tier] >= TIER_RANK.high);

    if (decision?.kind === 'KEEP' || decision?.kind === 'NOT_NEEDED') {
      if (!decision.reason.trim()) { blocked.push({ rowKey: row.key, reason: 'a reason is required' }); continue; }
      add(row.ref, decision.kind, decision.by, { reason: decision.reason });
      continue;
    }
    for (const m of manual) add(row.ref, 'MANUAL', 'engine', m.detail !== undefined ? { detail: m.detail } : {});

    if (writes.length === 0 && !hasHighKnowledge && decision?.kind !== 'WALKTHROUGH') continue;
    const to = decision?.to;
    if (!to) {
      if (writes.length > 0 || hasHighKnowledge) blocked.push({ rowKey: row.key, reason: 'pick someone' });
      continue;
    }
    if (!isHumanActive(snapshot.people[to], leaver, settings.appAccountId)) {
      blocked.push({ rowKey: row.key, reason: 'not an eligible owner (must be an active person other than the leaver)' });
      continue;
    }
    const el = eligibility(to, targetOf(row, idx.byKey), sctx);
    const lacksSpace = el.needs.some((n) => n.kind === 'space-permission');
    for (const need of el.needs.filter((n) => n.kind === 'project-role')) {
      const project = idx.objects.find((o) => o.ref.surface === 'J7' && o.projectKey === need.target);
      const ref: ObjectRef = project?.ref ?? { surface: 'J7', product: 'jira', id: need.target };
      add(ref, 'ROLE_ACTOR_ADD', decision.by, { detail: need.detail, to, warnings: ['widens access', `needed so they can be assigned in ${need.target}`] });
    }
    for (const w of writes) {
      if (lacksSpace && PAGE_ACTIONS.includes(w.action)) {
        add(row.ref, 'MANUAL', decision.by, { detail: `${w.action}${w.detail ? `:${w.detail}` : ''}`, to, warnings: ['needs space access first: grant view permission, then re-plan'] });
        continue;
      }
      const opts: { detail?: string; to: string; warnings?: string[] } = { to };
      if (w.detail !== undefined) opts.detail = w.detail;
      if (WIDENS_ACCESS.includes(w.action)) opts.warnings = ['widens access'];
      add(row.ref, w.action, decision.by, opts);
    }
    if (decision.kind === 'WALKTHROUGH' || hasHighKnowledge) {
      add(row.ref, 'KNOWLEDGE_TASK', decision.by, { to });
    }
  }

  const existing = new Map((input.existing ?? []).map((p) => [p.id, p]));
  const sorted = [...items.values()].sort((a, b) =>
    ACTION_RANK[a.action] - ACTION_RANK[b.action] || cmpStr(refKey(a.ref), refKey(b.ref)) || cmpStr(a.detail ?? '', b.detail ?? '') || cmpStr(a.id, b.id));
  const out: PlanItem[] = sorted.map((it, i) => {
    const prev = existing.get(it.id);
    const item: PlanItem = { ...it, order: i + 1 };
    if (prev) {
      item.state = prev.state;
      if (prev.before !== undefined) item.before = prev.before;
      if (prev.after !== undefined) item.after = prev.after;
      if (prev.error !== undefined) item.error = prev.error;
    }
    return item;
  });
  return { items: out, blocked };
}

/** Admin approval: PLANNED -> APPROVED for every item (§6 F5). */
export function approvePlan(items: PlanItem[]): PlanItem[] {
  return items.map((i) => (i.state === 'PLANNED' ? { ...i, state: 'APPROVED' } : i));
}
