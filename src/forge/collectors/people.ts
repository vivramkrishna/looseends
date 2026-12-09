// The leaver, everyone the snapshot mentions, and recent activity for successor ranking (plan §11.3).
// Only accountId, displayName, active and accountType are kept: never email.
import { PRODUCT_NAME } from '../../shared/brand';
import type { AccessFacts, Activity, AccountType, OwnedObject, Person, SurfaceId } from '../../shared/types';
import { type Http, HttpError, p } from '../http';
import type { Repo } from '../store/repo';
import type { Collector, CoverageDelta } from './types';

interface ApiUser { accountId: string; displayName?: string; active?: boolean; accountType?: string }

export function personOf(u: ApiUser): Person {
  const t = u.accountType;
  const accountType: AccountType = t === 'atlassian' || t === 'app' || t === 'customer' ? t : 'unknown';
  return { accountId: u.accountId, displayName: u.displayName ?? 'Unknown user', active: u.active === true, accountType };
}

const CONFLUENCE_SURFACES: SurfaceId[] = ['C1', 'C2', 'C3', 'C4', 'C6', 'C7', 'C8', 'C9'];

/** First job: the leaver, the site URL, the app's own account (never a successor) and whether Confluence exists. */
export const collectLeaver: Collector = async (ctx) => {
  const leaver = personOf(await ctx.http.json<ApiUser>('jira', 'GET', p`/rest/api/3/user?accountId=${ctx.leaverId}`));
  const info = await ctx.http.json<{ baseUrl?: string }>('jira', 'GET', '/rest/api/3/serverInfo');
  let appAccountId: string | undefined;
  try {
    appAccountId = (await ctx.http.json<{ accountId?: string }>('jira', 'GET', '/rest/api/3/myself', undefined, 'app')).accountId;
  } catch { /* unknown app account: the engine still excludes non-human accounts */ }
  let confluence = false;
  try {
    confluence = (await ctx.http.request('confluence', 'GET', '/wiki/api/v2/spaces?limit=1')).status === 200;
  } catch { confluence = false; }
  // With Confluence present, the Confluence jobs report their own coverage. A failed probe can also mean the app
  // is installed in Jira only, so say both: never claim Confluence was checked when it wasn't.
  const coverage: CoverageDelta[] = confluence ? [] : CONFLUENCE_SURFACES.map((surface) => ({
    surface, found: 0, scanned: 0, status: 'skipped', notApplicable: true,
    reason: `Confluence isn't on this site, or ${PRODUCT_NAME} isn't installed in it`,
  }));
  return {
    meta: { leaver, siteUrl: info.baseUrl ?? ctx.siteUrl, confluence, ...(appAccountId ? { appAccountId } : {}) },
    coverage,
  };
};

/** Every account id the snapshot mentions, most-mentioned first. */
export function mentionedIds(objects: OwnedObject[], members: string[][], leaverId: string): string[] {
  const n = new Map<string, number>();
  const add = (id: string | undefined, w = 1) => { if (id && id !== leaverId) n.set(id, (n.get(id) ?? 0) + w); };
  for (const o of objects) {
    add(o.ownerId); add(o.leadId); add(o.assigneeId);
    for (const s of o.shares ?? []) if (s.type === 'user') add(s.id, 2);
    for (const a of o.admins ?? []) if (a.kind === 'user') add(a.id);
    for (const [id, c] of Object.entries(o.commenters ?? {})) add(id, c);
    for (const c of o.contributors ?? []) add(c, 2);
  }
  for (const list of members) for (const id of list) add(id);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
}

/** Project role members, plus graph teammates (they are successor candidates too). */
async function membersOf(ctx: Parameters<Collector>[0]): Promise<string[][]> {
  const roles = (await ctx.repo.listMeta(ctx.caseId, 'members:')).map((m) => m.value as string[]);
  const teams = (await ctx.repo.getMeta<Record<string, string[]>>(ctx.caseId, 'graph:teams')) ?? {};
  return [...roles, Object.keys(teams)];
}

/** Can this person view the space? Checked on the space home page (Confluence has no per-space check). */
export async function canViewSpace(http: Http, repo: Repo, caseId: string, spaceKey: string, accountId: string): Promise<boolean | undefined> {
  const k = `spacekey:${spaceKey}`;
  let home = await repo.getMeta<string | null>(caseId, k);
  if (home === undefined) {
    const found = await http.json<{ results?: Array<{ homepageId?: string | null }> }>('confluence', 'GET', p`/wiki/api/v2/spaces?keys=${spaceKey}`);
    home = found.results?.[0]?.homepageId ? String(found.results[0].homepageId) : null;
    await repo.putMeta(caseId, k, home);
  }
  if (!home) return undefined;
  const r = await http.json<{ hasPermission?: boolean }>('confluence', 'POST', p`/wiki/rest/api/content/${home}/permission/check`, { subject: { type: 'user', identifier: accountId }, operation: 'read' });
  return r.hasPermission === true;
}

/** Resolve everyone mentioned, 50 per call. */
export const collectPeople: Collector = async (ctx, cursor) => {
  const c = (cursor as { i: number } | undefined) ?? { i: 0 };
  const ids = mentionedIds(await ctx.repo.listObjects(ctx.caseId), await membersOf(ctx), ctx.leaverId);
  const batch = ids.slice(c.i, c.i + 50);
  const people = (await ctx.repo.getMeta<Record<string, Person>>(ctx.caseId, 'people')) ?? {};
  if (batch.length > 0) {
    const query = batch.map((id) => `accountId=${encodeURIComponent(id)}`).join('&');
    const page = await ctx.http.json<{ values?: ApiUser[] }>('jira', 'GET', `/rest/api/3/user/bulk?maxResults=50&${query}`);
    for (const u of page.values ?? []) people[u.accountId] = personOf(u);
  }
  const nextI = c.i + batch.length;
  return { meta: { people }, next: nextI < ids.length ? { i: nextI } : undefined };
};

export const ACTIVITY_CAPS = { candidates: 15, projects: 5, components: 5, spaces: 3 } as const;

const q = (id: string) => `"${id.replace(/"/g, '')}"`;

function topKeys(values: Array<string | undefined>, cap: number): string[] {
  const n = new Map<string, number>();
  for (const v of values) if (v) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, cap).map(([k]) => k);
}

/**
 * Activity per candidate: open load, recent items per project and component, and whether they can be
 * assigned in each project (eligibility). Two candidates per call.
 */
export const collectActivity: Collector = async (ctx, cursor) => {
  const c = (cursor as { i: number } | undefined) ?? { i: 0 };
  const people = (await ctx.repo.getMeta<Record<string, Person>>(ctx.caseId, 'people')) ?? {};
  const appId = await ctx.repo.getMeta<string>(ctx.caseId, 'appAccountId');
  const objects = await ctx.repo.listObjects(ctx.caseId);
  const candidates = mentionedIds(objects, await membersOf(ctx), ctx.leaverId)
    .filter((id) => { const pp = people[id]; return !!pp && pp.active && pp.accountType === 'atlassian' && id !== appId; })
    .slice(0, ACTIVITY_CAPS.candidates);
  const projects = topKeys(objects.map((o) => o.projectKey), ACTIVITY_CAPS.projects);
  const components = topKeys(objects.map((o) => o.componentId), ACTIVITY_CAPS.components);
  const spaces = topKeys(objects.filter((o) => o.ref.product === 'confluence' && !o.personalSpaceOf).map((o) => o.spaceKey), ACTIVITY_CAPS.spaces);
  const teams = (await ctx.repo.getMeta<Record<string, string[]>>(ctx.caseId, 'graph:teams')) ?? {};
  const cql = async (query: string) => (await ctx.http.json<{ totalSize?: number }>('confluence', 'GET', `/wiki/rest/api/search?cql=${encodeURIComponent(query)}&limit=1`)).totalSize ?? 0;
  const count = async (jql: string) => (await ctx.http.json<{ count?: number }>('jira', 'POST', '/rest/api/3/search/approximate-count', { jql })).count ?? 0;

  const meta: Record<string, unknown> = {};
  // The engine compares candidates' teams with the leaver's (S_SAME_TEAM).
  if (c.i === 0) meta[`act:${ctx.leaverId}`] = { accountId: ctx.leaverId, projectIssues90d: {}, componentIssues90d: {}, spacesEdited90d: {}, teams: teams[ctx.leaverId] ?? [], openLoad: 0 } satisfies Activity;
  for (const id of candidates.slice(c.i, c.i + 2)) {
    const act: Activity = { accountId: id, projectIssues90d: {}, componentIssues90d: {}, spacesEdited90d: {}, teams: teams[id] ?? [], openLoad: 0 };
    const access: AccessFacts = { assignable: {}, spaceView: {} };
    try {
      act.openLoad = await count(`assignee = ${q(id)} AND statusCategory != Done`);
      for (const pk of projects) {
        const nItems = await count(`assignee = ${q(id)} AND project = ${q(pk)} AND updated >= -90d`);
        if (nItems > 0) act.projectIssues90d[pk] = nItems;
        const users = await ctx.http.json<ApiUser[]>('jira', 'GET', p`/rest/api/3/user/assignable/search?project=${pk}&accountId=${id}`);
        access.assignable![pk] = users.some((u) => u.accountId === id);
      }
      for (const comp of components) {
        const nItems = await count(`assignee = ${q(id)} AND component = ${comp} AND updated >= -90d`);
        if (nItems > 0) act.componentIssues90d[comp] = nItems;
      }
      for (const sk of spaces) {
        const edits = await cql(`contributor = ${q(id)} AND space = ${q(sk)} AND lastmodified >= now("-90d")`);
        if (edits > 0) act.spacesEdited90d[sk] = edits;
        const view = await canViewSpace(ctx.http, ctx.repo, ctx.caseId, sk, id);
        if (view !== undefined) access.spaceView![sk] = view;
      }
    } catch (e) {
      // Activity is evidence, not coverage: keep what we have and say so on the case.
      meta['activity:note'] = `activity incomplete: ${e instanceof HttpError ? e.message : String(e)}`;
    }
    meta[`act:${id}`] = act;
    meta[`access:${id}`] = access;
  }
  const nextI = c.i + 2;
  return { meta, next: nextI < candidates.length ? { i: nextI } : undefined };
};
