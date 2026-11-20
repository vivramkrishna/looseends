// Successor suggestions (plan §9.6): candidate pool, Understudy-style points table, eligibility,
// confidence and greedy load spreading.
import type {
  AccessGrant, ActionType, OrgSnapshot, OwnedObject, Reason, RowDecision, Settings, Suggestion,
} from '../shared/types';
import type { Indexed } from './normalize';
import { cmpStr, isHumanActive, nameOf, refKey } from './util';

export const POINTS = {
  coauthor: 4,
  commentEach: 3,
  commentMax: 9,
  uses: 5,
  sharedDirect: 2,
  sameTeam: 2,
  projectRoleOrSpace: 2,
  projectItemEach: 1,
  projectItemMax: 3,
  componentItemEach: 1,
  componentItemMax: 3,
  manager: 1,
  defaultSuccessor: 1,
  loadThreshold: 10,
  loadPenaltyEach: -0.5,
  loadPenaltyMax: -5,
} as const;

export const CONFIDENCE = { high: 8, medium: 4 } as const;

export function confidenceOf(points: number): Suggestion['confidence'] {
  if (points >= CONFIDENCE.high) return 'HIGH';
  if (points >= CONFIDENCE.medium) return 'MEDIUM';
  return 'LOW';
}

export interface SuccessorCtx {
  snapshot: OrgSnapshot;
  idx: Indexed;
  settings: Settings;
  managerId?: string;
}

export interface Target {
  key: string;
  obj?: OwnedObject;
  related: OwnedObject[]; // objects whose findings this row fixes (e.g. boards on a filter)
  actions: ActionType[];
}

function projectKeyOf(obj: OwnedObject): string | undefined {
  if (obj.projectKey) return obj.projectKey;
  return obj.shares?.find((s) => s.type === 'project')?.id;
}

/** Points for one candidate on one target (no load penalty). */
export function evidenceFor(accountId: string, t: Target, ctx: SuccessorCtx): Reason[] {
  const { snapshot, idx, settings } = ctx;
  const out: Reason[] = [];
  const objs = t.obj ? [t.obj, ...t.related] : t.related;
  const obj = t.obj;
  const leaver = snapshot.leaver.accountId;
  const act = snapshot.activity[accountId];

  if (obj) {
    const key = refKey(obj.ref);
    if ((obj.contributors ?? []).includes(accountId)) {
      out.push({ code: 'S_COAUTHOR', text: 'co-authored this page', points: POINTS.coauthor, factRef: `obj:${key}.contributors` });
    }
    const comments = obj.commenters?.[accountId] ?? 0;
    if (comments > 0) {
      out.push({ code: 'S_COMMENTED', text: `commented ${comments}× on this work item`, points: Math.min(POINTS.commentMax, comments * POINTS.commentEach), factRef: `obj:${key}.commenters.${accountId}` });
    }
    const consumers = idx.consumersOf.get(key) ?? [];
    const own = consumers.filter((c) => c.ownerId === accountId);
    if (own.length > 0) {
      out.push({ code: 'S_USES', text: `owns ${own.length} board(s), dashboard(s) or subscription(s) built on it`, points: POINTS.uses, factRef: `obj:${refKey(own[0]!.ref)}.ownerId` });
    }
    if ((obj.shares ?? []).some((s) => s.type === 'user' && s.id === accountId)) {
      out.push({ code: 'S_SHARED', text: 'shared with them directly', points: POINTS.sharedDirect, factRef: `obj:${key}.shares` });
    }
  }
  if (settings.useGraph && act) {
    const leaverTeams = snapshot.activity[leaver]?.teams ?? [];
    const common = act.teams.filter((tm) => leaverTeams.includes(tm)).sort(cmpStr);
    if (common.length > 0) {
      out.push({ code: 'S_SAME_TEAM', text: `in the same team as ${nameOf(snapshot, leaver)}`, points: POINTS.sameTeam, factRef: `act:${accountId}.teams` });
    }
  }
  const pk = objs.map(projectKeyOf).find((x) => x !== undefined);
  const sk = objs.map((o) => o.spaceKey).find((x) => x !== undefined);
  const comp = objs.map((o) => o.componentId).find((x) => x !== undefined);
  if (pk && (snapshot.projectMembers?.[pk] ?? []).includes(accountId)) {
    out.push({ code: 'S_PROJECT_ROLE', text: `member of a role in ${pk}`, points: POINTS.projectRoleOrSpace, factRef: `members:${pk}` });
  } else if (sk && (act?.spacesEdited90d[sk] ?? 0) > 0) {
    out.push({ code: 'S_SPACE_EDITS', text: `edits in space ${sk}`, points: POINTS.projectRoleOrSpace, factRef: `act:${accountId}.spacesEdited90d.${sk}` });
  }
  if (pk && act) {
    const n = act.projectIssues90d[pk] ?? 0;
    if (n > 0) out.push({ code: 'S_PROJECT_ITEMS', text: `${n} recent items in ${pk}`, points: Math.min(POINTS.projectItemMax, n * POINTS.projectItemEach), factRef: `act:${accountId}.projectIssues90d.${pk}` });
  }
  if (comp && act) {
    const n = act.componentIssues90d[comp] ?? 0;
    if (n > 0) out.push({ code: 'S_COMPONENT_ITEMS', text: `${n} recent items in this component`, points: Math.min(POINTS.componentItemMax, n * POINTS.componentItemEach), factRef: `act:${accountId}.componentIssues90d.${comp}` });
  }
  if (ctx.managerId === accountId) out.push({ code: 'S_MANAGER', text: 'named as manager on the case', points: POINTS.manager, factRef: 'case:managerId' });
  if (settings.defaultSuccessor === accountId) out.push({ code: 'S_DEFAULT', text: 'admin\'s default successor', points: POINTS.defaultSuccessor, factRef: 'settings:defaultSuccessor' });
  return out;
}

/** Candidate pool for a target (§9.6.1). Only active human accounts; never the leaver or the app. */
export function candidatePool(t: Target, ctx: SuccessorCtx): string[] {
  const { snapshot, idx, settings } = ctx;
  const leaver = snapshot.leaver.accountId;
  const pool = new Set<string>();
  const objs = t.obj ? [t.obj, ...t.related] : t.related;
  for (const o of objs) {
    for (const c of o.contributors ?? []) pool.add(c);
    for (const c of Object.keys(o.commenters ?? {})) pool.add(c);
    for (const s of o.shares ?? []) if (s.type === 'user' && s.id) pool.add(s.id);
    for (const c of idx.consumersOf.get(refKey(o.ref)) ?? []) if (c.ownerId) pool.add(c.ownerId);
  }
  if (settings.useGraph) {
    const leaverTeams = snapshot.activity[leaver]?.teams ?? [];
    for (const [id, a] of Object.entries(snapshot.activity)) if (a.teams.some((tm) => leaverTeams.includes(tm))) pool.add(id);
  }
  const pk = objs.map(projectKeyOf).find((x) => x !== undefined);
  const sk = objs.map((o) => o.spaceKey).find((x) => x !== undefined);
  const comp = objs.map((o) => o.componentId).find((x) => x !== undefined);
  if (pk) for (const m of snapshot.projectMembers?.[pk] ?? []) pool.add(m);
  for (const [id, a] of Object.entries(snapshot.activity)) {
    if ((pk && (a.projectIssues90d[pk] ?? 0) > 0) || (comp && (a.componentIssues90d[comp] ?? 0) > 0) || (sk && (a.spacesEdited90d[sk] ?? 0) > 0)) pool.add(id);
  }
  if (ctx.managerId) pool.add(ctx.managerId);
  if (settings.defaultSuccessor) pool.add(settings.defaultSuccessor);
  return [...pool].filter((id) => isHumanActive(snapshot.people[id], leaver, settings.appAccountId)).sort(cmpStr);
}

/** Eligibility for the row's actions (§9.6.4). Unknown access is treated as fine but never invented. */
export function eligibility(accountId: string, t: Target, ctx: SuccessorCtx): { eligible: boolean; needs: AccessGrant[] } {
  const { snapshot, settings } = ctx;
  if (!isHumanActive(snapshot.people[accountId], snapshot.leaver.accountId, settings.appAccountId)) return { eligible: false, needs: [] };
  const access = snapshot.access?.[accountId];
  const needs: AccessGrant[] = [];
  let eligible = true;
  const objs = t.obj ? [t.obj, ...t.related] : t.related;
  const pk = objs.map(projectKeyOf).find((x) => x !== undefined);
  const sk = objs.map((o) => o.spaceKey).find((x) => x !== undefined);
  const assignActions: ActionType[] = ['PROJECT_LEAD', 'COMPONENT_LEAD', 'ISSUE_ASSIGNEE'];
  if (pk && t.actions.some((a) => assignActions.includes(a)) && access?.assignable?.[pk] === false) {
    const project = snapshot.objects.find((o) => o.ref.surface === 'J7' && o.projectKey === pk);
    needs.push({ kind: 'project-role', target: pk, detail: project?.grantRoleId ?? 'Users' });
  }
  if (sk && t.actions.some((a) => a === 'PAGE_OWNER' || a === 'PAGE_RESTRICTION_ADD') && access?.spaceView?.[sk] === false) {
    needs.push({ kind: 'space-permission', target: sk, detail: 'view' });
    eligible = false; // granting space access is ASSIST only
  }
  return { eligible, needs };
}

function recentActivity(snapshot: OrgSnapshot, id: string): number {
  const a = snapshot.activity[id];
  if (!a) return 0;
  const sum = (r: Record<string, number>) => Object.values(r).reduce((s, n) => s + n, 0);
  return sum(a.projectIssues90d) + sum(a.componentIssues90d) + sum(a.spacesEdited90d);
}

export function rankTarget(t: Target, ctx: SuccessorCtx, received: Map<string, number>): Suggestion[] {
  const scored = candidatePool(t, ctx).map((id) => {
    const reasons = evidenceFor(id, t, ctx);
    const r = received.get(id) ?? 0;
    if (r > POINTS.loadThreshold) {
      const pen = Math.max(POINTS.loadPenaltyMax, (r - POINTS.loadThreshold) * POINTS.loadPenaltyEach);
      reasons.push({ code: 'S_LOAD', text: `already receives ${r} items in this case`, points: pen });
    }
    const points = reasons.reduce((s, x) => s + (x.points ?? 0), 0);
    // Confidence is about evidence; the load penalty only reorders candidates (DECISIONS D-006).
    const evidence = reasons.filter((x) => x.code !== 'S_LOAD').reduce((s, x) => s + (x.points ?? 0), 0);
    const el = eligibility(id, t, ctx);
    const s: Suggestion = { accountId: id, points, confidence: confidenceOf(evidence), reasons, eligible: el.eligible };
    if (el.needs.length > 0) s.needs = el.needs;
    return { s, received: r, recent: recentActivity(ctx.snapshot, id) };
  });
  scored.sort((a, b) => b.s.points - a.s.points || a.received - b.received || b.recent - a.recent || cmpStr(a.s.accountId, b.s.accountId));
  // A candidate with no evidence at all is not a suggestion.
  const withEvidence = scored.filter((x) => x.s.reasons.some((r) => (r.points ?? 0) > 0));
  const top = withEvidence.slice(0, 3).map((x) => x.s);
  if (!top.some((s) => s.eligible)) {
    const firstEligible = withEvidence.find((x) => x.s.eligible);
    if (firstEligible) top.push(firstEligible.s);
  }
  return top;
}

export function bestEligible(suggestions: Suggestion[]): Suggestion | undefined {
  return suggestions.find((s) => s.eligible);
}

/**
 * Greedy load spreading (§9.6.3): targets in descending severity; each pick adds to `received`.
 * Admin overrides are fixed and count toward `received` from the start.
 */
export function spreadLoad(
  targets: Array<Target & { severity: number }>, ctx: SuccessorCtx, decisions: Record<string, RowDecision> = {},
): Record<string, Suggestion[]> {
  const received = new Map<string, number>();
  for (const d of Object.values(decisions)) {
    if ((d.kind === 'TRANSFER' || d.kind === 'WALKTHROUGH') && d.to) received.set(d.to, (received.get(d.to) ?? 0) + 1);
  }
  const ordered = [...targets].sort((a, b) => b.severity - a.severity || cmpStr(a.key, b.key));
  const out: Record<string, Suggestion[]> = {};
  for (const t of ordered) {
    const sugg = rankTarget(t, ctx, received);
    out[t.key] = sugg;
    if (decisions[t.key]) continue;
    const pick = bestEligible(sugg);
    if (pick) received.set(pick.accountId, (received.get(pick.accountId) ?? 0) + 1);
  }
  return out;
}
