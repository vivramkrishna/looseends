// Baselines (plan §19.2). Each returns the object keys it would surface and, where it picks
// successors, one successor per row.
import type { OrgSnapshot } from '../../src/shared/types';

export interface BaselineResult {
  found: Set<string>;
  successor?: Record<string, string>; // rowKey -> picked successor
}

const key = (s: string, id: string) => `${s}:${id}`;

/** B1: "assignee = leaver" open items: what most handovers do. */
export function assigneeOnly(s: OrgSnapshot): BaselineResult {
  const L = s.leaver.accountId;
  return { found: new Set(s.objects.filter((o) => o.ref.surface === 'J9' && o.assigneeId === L && o.statusCategory !== 'done').map((o) => key('J9', o.ref.id))) };
}

/** B2: a Jira-only offboarding tool (filters, dashboards, project/component leads, open issues), one successor for all. */
export function jiraOnlyTool(s: OrgSnapshot, managerId: string): BaselineResult {
  const L = s.leaver.accountId;
  const found = new Set<string>();
  for (const o of s.objects) {
    const sf = o.ref.surface;
    if ((sf === 'J1' || sf === 'J3') && o.ownerId === L) found.add(key(sf, o.ref.id));
    if ((sf === 'J7' || sf === 'J8') && o.leadId === L) found.add(key(sf, o.ref.id));
    if (sf === 'J9' && o.assigneeId === L && o.statusCategory !== 'done') found.add(key(sf, o.ref.id));
  }
  return { found, successor: Object.fromEntries([...found].map((k) => [k, managerId])) };
}

/** B3: native admin screens: Shared filters and Shared dashboards owned by the person. */
export function nativeScreens(s: OrgSnapshot): BaselineResult {
  const L = s.leaver.accountId;
  return { found: new Set(s.objects.filter((o) => (o.ref.surface === 'J1' || o.ref.surface === 'J3') && o.ownerId === L).map((o) => key(o.ref.surface, o.ref.id))) };
}
