import type {
  BreakMode, ObjectRef, OrgSnapshot, OwnedObject, Person, Settings, SurfaceId, Tier,
} from '../shared/types';

export const BLOCKING_MODES: readonly BreakMode[] = ['BREAKS', 'LOCKS', 'DARK', 'MISROUTES'];
export const ALL_MODES: readonly BreakMode[] = ['BREAKS', 'LOCKS', 'DARK', 'MISROUTES', 'ORPHANS', 'KNOWLEDGE', 'STALE'];

/** P0 surfaces whose coverage must be complete for READY (§9.8 rule 1). J6 is handled by the checklist. */
export const P0_SURFACES: readonly SurfaceId[] = ['J1', 'J3', 'J5', 'J7', 'J8', 'J9', 'C1', 'C2', 'C3', 'C6'];

export const SURFACE_NAMES: Record<SurfaceId, string> = {
  J1: 'filters', J2: 'filter subscriptions', J3: 'dashboards', J4: 'dashboard gadgets', J5: 'boards',
  J6: 'board administrators', J7: 'project leads', J8: 'component leads', J9: 'open work items',
  J10: 'user fields', J11: 'project roles', J12: 'permission schemes', J13: 'filter JQL references',
  J14: 'pending approvals', J15: 'automation rules', J16: 'security and notification schemes',
  C1: 'page owners', C2: 'page edit restrictions', C3: 'page view restrictions', C4: 'space administrators',
  C5: 'personal space pages', C6: 'sole-author pages', C7: 'Confluence tasks', C8: 'page mentions',
  C9: 'whiteboards and databases', X1: 'Atlassian teams', X2: 'goals and projects', X3: 'Assets objects',
  X4: 'on-call schedules', M1: 'tokens, webhooks and integrations',
};

export const DEFAULT_RUNBOOK_LABELS = ['runbook', 'playbook', 'sop', 'on-call', 'oncall', 'incident', 'procedure', 'escalation'];
const RUNBOOK_TITLE = /runbook|playbook|\bsop\b|on-?call|incident|how ?to|procedure|escalation/i;

export const DEFAULT_SETTINGS: Settings = {
  runbookLabels: DEFAULT_RUNBOOK_LABELS,
  blockOnCriticalKnowledge: false,
  requireChecklist: true,
  useGraph: true,
};

export function refKey(ref: ObjectRef): string {
  return `${ref.surface}:${ref.id}`;
}

export function tierOf(severity: number): Tier {
  if (severity >= 70) return 'critical';
  if (severity >= 45) return 'high';
  if (severity >= 25) return 'medium';
  return 'low';
}

export const TIER_RANK: Record<Tier, number> = { critical: 3, high: 2, medium: 1, low: 0 };

export function clamp(min: number, max: number, v: number): number {
  return Math.max(min, Math.min(max, v));
}

export function isRunbook(obj: Pick<OwnedObject, 'labels' | 'title'>, runbookLabels: readonly string[]): boolean {
  const labels = (obj.labels ?? []).map((l) => l.toLowerCase());
  if (labels.some((l) => runbookLabels.includes(l))) return true;
  return RUNBOOK_TITLE.test(obj.title);
}

/** Can this account own things? (I-9) */
export function isHumanActive(p: Person | undefined, leaverId: string, appAccountId?: string): p is Person {
  return !!p && p.active && p.accountType === 'atlassian' && p.accountId !== leaverId && p.accountId !== appAccountId;
}

export function nameOf(snapshot: OrgSnapshot, accountId: string | undefined): string {
  if (!accountId) return 'nobody';
  return snapshot.people[accountId]?.displayName ?? (accountId === snapshot.leaver.accountId ? snapshot.leaver.displayName : 'Unknown user');
}

export function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
