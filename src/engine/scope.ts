// Role change mode (plan §4.1 P2 #5): the person moves teams and keeps the account, so only what they hold in
// the projects and spaces they are leaving is handed over. Pure: narrows the snapshot before analysis.
import type { OrgSnapshot, OwnedObject } from '../shared/types';
import { refKey } from './util';

export interface CaseScope { projects: string[]; spaces: string[] }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A filter's JQL limits it to one of these projects (`project = KEY` or `project in (…, KEY, …)`). */
export function jqlInProjects(jql: string | undefined, projects: string[]): boolean {
  if (!jql) return false;
  return projects.some((k) => new RegExp(`\\bproject\\s*(=\\s*"?${escape(k)}"?(?![\\w-])|in\\s*\\([^)]*\\b"?${escape(k)}"?(?![\\w-]))`, 'i').test(jql));
}

function inScope(o: OwnedObject, s: CaseScope): boolean {
  if (o.projectKey && s.projects.includes(o.projectKey)) return true;
  if (o.spaceKey && s.spaces.includes(o.spaceKey)) return true;
  if (o.ref.surface === 'J7' && s.projects.includes(o.ref.id)) return true;
  if (o.ref.surface === 'J11' && s.projects.includes(o.ref.id.split(':')[0] ?? '')) return true;
  if (o.ref.surface === 'C4' && s.spaces.includes(o.ref.id)) return true;
  if (o.ref.surface === 'J1' && jqlInProjects(o.jql, s.projects)) return true;
  return false;
}

/** Keep objects in the scope, plus filters and dashboards that in-scope objects use or that read only in-scope projects. */
export function scopeSnapshot(snapshot: OrgSnapshot, scope: CaseScope): OrgSnapshot {
  const keep = new Set(snapshot.objects.filter((o) => inScope(o, scope)).map((o) => refKey(o.ref)));
  // Filters a kept board or dashboard runs on travel with it.
  for (const o of snapshot.objects) if (keep.has(refKey(o.ref))) for (const u of o.uses ?? []) keep.add(refKey(u));
  // Dashboards whose gadgets only read kept filters belong to the team being left.
  for (const o of snapshot.objects) {
    if (o.ref.surface === 'J3' && (o.uses?.length ?? 0) > 0 && o.uses!.every((u) => keep.has(refKey(u)))) keep.add(refKey(o.ref));
  }
  return { ...snapshot, objects: snapshot.objects.filter((o) => keep.has(refKey(o.ref))) };
}
