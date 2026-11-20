// Severity (plan §9.5): base + reach + criticality + exclusivity, each term a Reason with points.
// Changing a weight needs a DECISIONS.md entry and a bench run.
import type { Reason } from '../shared/types';
import type { RawFinding, RuleCtx } from './findings/rules';
import { hasBroadShare } from './findings/rules';
import { addDays, clamp, isRunbook, refKey } from './util';

export const WEIGHTS = {
  shareBroadAll: 15, // global or authenticated
  shareBroadScoped: 8, // project, group, role
  shareUser: 2,
  shareUserMax: 6,
  usedBy: 5,
  usedByMax: 15,
  inflowPer: 10, // recentInflow90d / 10
  inflowMax: 15,
  pageChildren: 5,
  pageChildrenMin: 5,
  pageViewers: 5,
  pageViewersMin: 20,
  spaceOrRole: 10,
  runbook: 15,
  incident: 10,
  priority: 10,
  dueSoon: 10,
  dueSoonDays: 14,
  inProgress: 5,
  sole: 15,
  shared: -20,
  automationDisabled: -20,
} as const;

const HIGH_PRIORITIES = new Set(['highest', 'high', 'blocker', 'critical']);

export interface SeverityInput {
  today: string; // ISO date
  lastDay?: string;
}

export function severityReasons(raw: RawFinding, ctx: RuleCtx, input: SeverityInput): Reason[] {
  const out: Reason[] = [];
  const obj = raw.obj;
  const W = WEIGHTS;

  if (raw.rule) {
    if (raw.rule.state === 'DISABLED') out.push({ code: 'R_RULE_DISABLED', text: 'rule is disabled', points: W.automationDisabled, factRef: `auto:${raw.rule.ruleId}` });
    return out;
  }
  if (!obj) return out;
  const key = refKey(obj.ref);
  const kind = obj.ref.surface;

  // reach
  if (kind === 'J1' || kind === 'J3') {
    const shares = obj.shares ?? [];
    if (shares.some((s) => s.type === 'global' || s.type === 'authenticated')) {
      out.push({ code: 'R_SHARED_ALL', text: 'shared with everyone logged in', points: W.shareBroadAll, factRef: `obj:${key}.shares` });
    } else if (hasBroadShare(obj)) {
      out.push({ code: 'R_SHARED_SCOPED', text: 'shared with a project, group or role', points: W.shareBroadScoped, factRef: `obj:${key}.shares` });
    }
    const users = shares.filter((s) => s.type === 'user').length;
    if (users > 0) out.push({ code: 'R_SHARED_USERS', text: `shared with ${users} person(s)`, points: Math.min(W.shareUserMax, users * W.shareUser), factRef: `obj:${key}.shares` });
    if (kind === 'J1') {
      const consumers = new Set([...(obj.usedBy ?? []).map(refKey), ...(ctx.idx.usersOf.get(key) ?? []).map((c) => refKey(c.ref))]);
      if (consumers.size > 0) {
        const factRef = obj.usedBy?.length ? `obj:${key}.usedBy` : `obj:${refKey(ctx.idx.usersOf.get(key)![0]!.ref)}.uses`;
        out.push({ code: 'R_USED_BY', text: `used by ${consumers.size} board(s), dashboard(s) or subscription(s)`, points: Math.min(W.usedByMax, consumers.size * W.usedBy), factRef });
      }
    }
  }
  if ((kind === 'J7' || kind === 'J8') && (obj.recentInflow90d ?? 0) > 0) {
    const pts = Math.min(W.inflowMax, Math.floor((obj.recentInflow90d ?? 0) / W.inflowPer));
    if (pts > 0) out.push({ code: 'R_INFLOW', text: `${obj.recentInflow90d} new items in 90 days`, points: pts, factRef: `obj:${key}.recentInflow90d` });
  }
  if (kind === 'C1') {
    if ((obj.childCount ?? 0) >= W.pageChildrenMin) out.push({ code: 'R_CHILDREN', text: `${obj.childCount} child pages`, points: W.pageChildren, factRef: `obj:${key}.childCount` });
    if (obj.viewers90d !== undefined && obj.viewers90d >= W.pageViewersMin) out.push({ code: 'R_VIEWERS', text: `${obj.viewers90d} viewers in 90 days`, points: W.pageViewers, factRef: `obj:${key}.viewers90d` });
  }
  if (kind === 'C4' || kind === 'J11' || kind === 'J12') {
    out.push({ code: 'R_ADMIN_SCOPE', text: kind === 'C4' ? 'controls a whole space' : 'controls project access', points: W.spaceOrRole, factRef: `obj:${key}.admins` });
  }

  // criticality
  if ((kind === 'C1' || kind === 'J9') && isRunbook(obj, ctx.settings.runbookLabels)) {
    out.push({ code: 'R_RUNBOOK', text: 'runbook-like (labels or title)', points: W.runbook, factRef: `obj:${key}.title` });
  }
  if (obj.linkedFromIncident) out.push({ code: 'R_INCIDENT', text: 'linked from incident work', points: W.incident, factRef: `obj:${key}.linkedFromIncident` });
  if (kind === 'J9') {
    if (obj.priority && HIGH_PRIORITIES.has(obj.priority.toLowerCase())) {
      out.push({ code: 'R_PRIORITY', text: `${obj.priority} priority`, points: W.priority, factRef: `obj:${key}.priority` });
    }
    if (obj.dueDate) {
      const anchor = input.lastDay ?? input.today;
      if (obj.dueDate.slice(0, 10) <= addDays(anchor, W.dueSoonDays)) {
        out.push({ code: 'R_DUE_SOON', text: `due ${obj.dueDate.slice(0, 10)}, within ${W.dueSoonDays} days of ${input.lastDay ? 'the last day' : 'today'}`, points: W.dueSoon, factRef: `obj:${key}.dueDate` });
      }
    }
    if (obj.statusCategory === 'indeterminate') out.push({ code: 'R_IN_PROGRESS', text: 'in progress', points: W.inProgress, factRef: `obj:${key}.statusCategory` });
  }

  // exclusivity
  if (raw.surface === 'C2' || raw.surface === 'C3' || raw.surface === 'C4' || raw.surface === 'J11' || raw.surface === 'J12') {
    out.push({ code: 'R_SOLE', text: 'nobody else and no group can step in', points: W.sole, factRef: raw.reasons[0]?.factRef });
  } else if (raw.surface === 'C1' || raw.surface === 'C6') {
    const contributors = obj.contributors ?? [];
    if (contributors.length > 0 && contributors.every((c) => c === ctx.leaverId)) {
      out.push({ code: 'R_SOLE_EDITOR', text: 'the leaver is the only editor', points: W.sole, factRef: `obj:${key}.contributors` });
    } else if (contributors.some((c) => c !== ctx.leaverId)) {
      out.push({ code: 'R_COAUTHORED', text: 'others have edited it too', points: W.shared, factRef: `obj:${key}.contributors` });
    }
  }
  return out;
}

export function scoreOf(reasons: Reason[]): number {
  return clamp(0, 100, reasons.reduce((s, r) => s + (r.points ?? 0), 0));
}
