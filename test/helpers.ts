import type {
  Activity, Coverage, ObjectRef, OrgSnapshot, OwnedObject, Person, Product, SurfaceId,
} from '../src/shared/types';
import { P0_SURFACES } from '../src/engine/util';

export const L = 'acc-leaver';
export const SITE = 'https://example.atlassian.net';

export function person(accountId: string, displayName = accountId, extra: Partial<Person> = {}): Person {
  return { accountId, displayName, active: true, accountType: 'atlassian', ...extra };
}

function productOf(s: SurfaceId): Product {
  if (s.startsWith('J')) return 'jira';
  if (s.startsWith('C')) return 'confluence';
  return 'atlassian';
}

export function ref(surface: SurfaceId, id: string): ObjectRef {
  return { surface, product: productOf(surface), id };
}

export function obj(surface: SurfaceId, id: string, extra: Partial<OwnedObject> = {}): OwnedObject {
  return { ref: ref(surface, id), title: `${surface} ${id}`, url: `${SITE}/${surface}/${id}`, sources: ['REST'], ...extra };
}

export function activity(accountId: string, extra: Partial<Activity> = {}): Activity {
  return { accountId, projectIssues90d: {}, componentIssues90d: {}, spacesEdited90d: {}, teams: [], openLoad: 0, ...extra };
}

export function fullCoverage(status: Coverage['status'] = 'complete'): Coverage[] {
  return P0_SURFACES.map((surface) => ({ surface, status, found: 0, scanned: 0, source: 'REST' as const }));
}

export function snap(objects: OwnedObject[], opts: Partial<OrgSnapshot> & { others?: Person[] } = {}): OrgSnapshot {
  const leaver = person(L, 'Maya Leaver');
  const people: Record<string, Person> = { [L]: leaver };
  for (const p of opts.others ?? []) people[p.accountId] = p;
  const { others: _others, ...rest } = opts;
  return {
    takenAt: '2026-12-01T09:00:00Z',
    siteUrl: SITE,
    leaver,
    people,
    objects,
    activity: {},
    coverage: fullCoverage(),
    automation: { source: 'EXPORT', uploadedAt: '2026-12-01T09:00:00Z', ruleCount: 0, rules: [], warnings: [] },
    ...rest,
  };
}
