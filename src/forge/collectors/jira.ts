// Jira collectors (plan §11.3): J1 filters, J3 dashboards, J5 boards, J7 projects, J8 components,
// J9 open work, J11 project roles. All run as the admin (asUser).
import type { OwnedObject, Principal, Share } from '../../shared/types';
import { HttpError, p } from '../http';
import type { Collector, CollectCtx, CoverageDelta, JobOutput } from './types';

export const CAPS = { dashboards: 1000, projects: 300, boards: 500, issues: 500, roleProjects: 50 } as const;

interface Paged<T> { values?: T[]; isLast?: boolean; total?: number; startAt?: number }
interface SharePermission {
  type: string;
  project?: { key?: string; id?: string };
  role?: { id?: number | string };
  group?: { groupId?: string; name?: string };
  user?: { accountId?: string };
}

const site = (ctx: CollectCtx) => ctx.siteUrl.replace(/\/$/, '');

export function shareOf(sp: SharePermission): Share | undefined {
  switch (sp.type) {
    case 'global': return { type: 'global' };
    case 'loggedin':
    case 'authenticated': return { type: 'authenticated' };
    case 'project':
    case 'project-unknown':
      if (sp.role?.id !== undefined) return { type: 'role', id: `${sp.project?.key ?? '?'}:${sp.role.id}` };
      return sp.project?.key ? { type: 'project', id: sp.project.key } : { type: 'project' };
    case 'projectRole': return { type: 'role', id: `${sp.project?.key ?? '?'}:${sp.role?.id ?? '?'}` };
    case 'group': {
      const id = sp.group?.groupId ?? sp.group?.name;
      return id ? { type: 'group', id } : { type: 'group' };
    }
    case 'user': return sp.user?.accountId ? { type: 'user', id: sp.user.accountId } : undefined;
    default: return undefined;
  }
}

const shares = (list?: SharePermission[]) => (list ?? []).map(shareOf).filter((s): s is Share => !!s);
const next = (page: Paged<unknown>, startAt: number) => (page.isLast !== false || (page.values?.length ?? 0) === 0 ? undefined : { startAt: startAt + (page.values?.length ?? 0) });

/** J1: filters owned by the leaver. Needs overrideSharePermissions to see private ones (admin only). */
export const collectFilters: Collector = async (ctx, cursor) => {
  const c = (cursor as { startAt: number; override: boolean } | undefined) ?? { startAt: 0, override: true };
  const base = p`/rest/api/3/filter/search?accountId=${ctx.leaverId}&expand=owner,jql,sharePermissions&maxResults=50&startAt=${c.startAt}`;
  let page: Paged<{ id: string; name: string; owner?: { accountId?: string }; jql?: string; viewUrl?: string; sharePermissions?: SharePermission[] }>;
  let partial: CoverageDelta | undefined;
  try {
    page = await ctx.http.json('jira', 'GET', c.override ? `${base}&overrideSharePermissions=true` : base);
  } catch (e) {
    if (!(e instanceof HttpError) || !c.override || !(e.status === 400 || e.denied)) throw e;
    page = await ctx.http.json('jira', 'GET', base);
    c.override = false;
  }
  if (!c.override) partial = { surface: 'J1', found: 0, scanned: 0, status: 'partial', reason: 'private filters not visible: needs Jira admin' };
  const objects: OwnedObject[] = (page.values ?? []).filter((f) => f.owner?.accountId === ctx.leaverId).map((f) => ({
    ref: { surface: 'J1', product: 'jira', id: String(f.id) },
    title: f.name,
    url: f.viewUrl ?? `${site(ctx)}/issues/?filter=${f.id}`,
    ownerId: ctx.leaverId,
    shares: shares(f.sharePermissions),
    ...(f.jql ? { jql: f.jql } : {}),
    sources: ['REST'],
  }));
  const n = next(page, c.startAt);
  return {
    objects,
    coverage: [{ surface: 'J1', found: objects.length, scanned: page.values?.length ?? 0 }, ...(partial ? [partial] : [])],
    next: n ? { ...n, override: c.override } : undefined,
  };
};

/**
 * J3: dashboards owned by the leaver. The search ignores accountId (VERIFY-LOG J3), so page all
 * dashboards the admin can see. Dashboards shared with nobody are invisible but affect only the leaver (D-031).
 */
export const collectDashboards: Collector = async (ctx, cursor) => {
  const c = (cursor as { startAt: number } | undefined) ?? { startAt: 0 };
  const page = await ctx.http.json<Paged<{ id: string; name: string; owner?: { accountId?: string }; view?: string; sharePermissions?: SharePermission[] }>>(
    'jira', 'GET', p`/rest/api/3/dashboard/search?expand=owner,sharePermissions&maxResults=50&startAt=${c.startAt}`);
  const values = page.values ?? [];
  const objects: OwnedObject[] = values.filter((d) => d.owner?.accountId === ctx.leaverId).map((d) => ({
    ref: { surface: 'J3', product: 'jira', id: String(d.id) },
    title: d.name,
    url: d.view && d.view.startsWith('http') ? d.view : `${site(ctx)}/jira/dashboards/${d.id}`,
    ownerId: ctx.leaverId,
    shares: shares(d.sharePermissions),
    sources: ['REST'],
  }));
  const coverage: CoverageDelta[] = [{ surface: 'J3', found: objects.length, scanned: values.length }];
  let n = next(page, c.startAt);
  if (n && n.startAt >= CAPS.dashboards) {
    coverage.push({ surface: 'J3', found: 0, scanned: 0, status: 'partial', reason: `stopped after ${CAPS.dashboards} dashboards` });
    n = undefined;
  }
  if (!n) coverage.push({ surface: 'J3', found: 0, scanned: 0, reason: 'dashboards shared with nobody are not visible to admins; they affect only the person' });
  return { objects, coverage, next: n };
};

const PREFERRED_GRANT_ROLES = ['member', 'members', 'developers', 'users'];

function roleIds(roles: Record<string, string>): Array<{ name: string; id: string }> {
  return Object.entries(roles).map(([name, url]) => ({ name, id: url.split('/').pop() ?? '' })).filter((r) => /^\d+$/.test(r.id));
}

/** J7: projects led by the leaver, with the default-assignee setting and a role to grant access through. */
export const collectProjects: Collector = async (ctx, cursor) => {
  const c = (cursor as { startAt: number } | undefined) ?? { startAt: 0 };
  const page = await ctx.http.json<Paged<{ id: string; key: string; name: string; lead?: { accountId?: string } }>>(
    'jira', 'GET', p`/rest/api/3/project/search?expand=lead&maxResults=50&startAt=${c.startAt}`);
  const values = page.values ?? [];
  const objects: OwnedObject[] = [];
  for (const pr of values.filter((x) => x.lead?.accountId === ctx.leaverId)) {
    const detail = await ctx.http.json<{ assigneeType?: string; roles?: Record<string, string> }>('jira', 'GET', p`/rest/api/3/project/${pr.key}`);
    const roles = roleIds(detail.roles ?? {});
    const grant = PREFERRED_GRANT_ROLES.map((n) => roles.find((r) => r.name.toLowerCase() === n)).find((r) => !!r);
    objects.push({
      ref: { surface: 'J7', product: 'jira', id: pr.key },
      title: pr.name,
      url: `${site(ctx)}/browse/${pr.key}`,
      leadId: ctx.leaverId,
      projectKey: pr.key,
      defaultAssigneeIsLead: detail.assigneeType === 'PROJECT_LEAD',
      ...(grant ? { grantRoleId: grant.id } : {}),
      sources: ['REST'],
    });
  }
  return { objects, coverage: [{ surface: 'J7', found: objects.length, scanned: values.length }], next: next(page, c.startAt) };
};

/** J8: components led by the leaver, across every project the admin can browse. */
export const collectComponents: Collector = async (ctx, cursor) => {
  const c = (cursor as { startAt: number } | undefined) ?? { startAt: 0 };
  const page = await ctx.http.json<Paged<{ key: string }>>('jira', 'GET', p`/rest/api/3/project/search?maxResults=10&startAt=${c.startAt}`);
  const objects: OwnedObject[] = [];
  const coverage: CoverageDelta[] = [];
  let scanned = 0;
  for (const pr of page.values ?? []) {
    let comps: Array<{ id: string; name: string; lead?: { accountId?: string }; assigneeType?: string }>;
    try {
      comps = await ctx.http.json('jira', 'GET', p`/rest/api/3/project/${pr.key}/components`);
    } catch (e) {
      if (e instanceof HttpError && (e.denied || e.missing)) {
        coverage.push({ surface: 'J8', found: 0, scanned: 0, status: 'partial', reason: 'some projects\' components could not be read' });
        continue;
      }
      throw e;
    }
    scanned += comps.length;
    for (const cp of comps.filter((x) => x.lead?.accountId === ctx.leaverId)) {
      objects.push({
        ref: { surface: 'J8', product: 'jira', id: String(cp.id) },
        title: `${cp.name} (${pr.key})`,
        url: `${site(ctx)}/issues/?jql=${encodeURIComponent(`component = ${cp.id}`)}`,
        leadId: ctx.leaverId,
        projectKey: pr.key,
        componentId: String(cp.id),
        defaultAssigneeIsLead: cp.assigneeType === 'COMPONENT_LEAD',
        sources: ['REST'],
      });
    }
  }
  coverage.unshift({ surface: 'J8', found: objects.length, scanned });
  let n = next(page, c.startAt);
  if (n && n.startAt >= CAPS.projects) {
    coverage.push({ surface: 'J8', found: 0, scanned: 0, status: 'partial', reason: `stopped after ${CAPS.projects} projects` });
    n = undefined;
  }
  return { objects, coverage, next: n };
};

interface SearchIssue {
  key: string;
  fields: {
    summary?: string;
    status?: { statusCategory?: { key?: string } };
    priority?: { name?: string };
    duedate?: string | null;
    project?: { key?: string };
    components?: Array<{ id: string }>;
    labels?: string[];
    watches?: { watchCount?: number };
    comment?: { comments?: Array<{ author?: { accountId?: string } }> };
  };
}

/** J9: open work assigned to the leaver, most urgent first. Comment authors come with the search. */
export const collectIssues: Collector = async (ctx, cursor) => {
  const c = (cursor as { token?: string; seen: number } | undefined) ?? { seen: 0 };
  const body: Record<string, unknown> = {
    jql: `assignee = "${ctx.leaverId.replace(/"/g, '')}" AND statusCategory != Done ORDER BY priority DESC, duedate ASC`,
    fields: ['summary', 'status', 'priority', 'duedate', 'project', 'components', 'labels', 'watches', 'comment'],
    maxResults: 50,
  };
  if (c.token) body.nextPageToken = c.token;
  const page = await ctx.http.json<{ issues?: SearchIssue[]; nextPageToken?: string; isLast?: boolean }>('jira', 'POST', '/rest/api/3/search/jql', body);
  const issues = page.issues ?? [];
  const objects: OwnedObject[] = issues.map((i) => {
    const commenters: Record<string, number> = {};
    for (const cm of i.fields.comment?.comments ?? []) {
      const a = cm.author?.accountId;
      if (a) commenters[a] = (commenters[a] ?? 0) + 1;
    }
    const cat = i.fields.status?.statusCategory?.key;
    const o: OwnedObject = {
      ref: { surface: 'J9', product: 'jira', id: i.key },
      title: `${i.key} ${i.fields.summary ?? ''}`.trim(),
      url: `${site(ctx)}/browse/${i.key}`,
      assigneeId: ctx.leaverId,
      commenters,
      sources: ['REST'],
    };
    if (i.fields.project?.key) o.projectKey = i.fields.project.key;
    if (i.fields.components?.[0]) o.componentId = String(i.fields.components[0].id);
    if (i.fields.labels?.length) o.labels = i.fields.labels;
    if (i.fields.priority?.name) o.priority = i.fields.priority.name;
    if (i.fields.duedate) o.dueDate = i.fields.duedate;
    if (cat === 'new' || cat === 'indeterminate' || cat === 'done') o.statusCategory = cat;
    if (i.fields.watches?.watchCount !== undefined) o.watchers = i.fields.watches.watchCount;
    return o;
  });
  const seen = c.seen + issues.length;
  const coverage: CoverageDelta[] = [{ surface: 'J9', found: objects.length, scanned: issues.length }];
  const more = !!page.nextPageToken && page.isLast !== true && issues.length > 0;
  if (more && seen >= CAPS.issues) {
    coverage.push({ surface: 'J9', found: 0, scanned: 0, status: 'partial', reason: `${CAPS.issues} most urgent work items checked; there are more` });
    return { objects, coverage };
  }
  return { objects, coverage, next: more ? { token: page.nextPageToken, seen } : undefined };
};

/** J5: boards whose saved filter is one of the leaver's filters (J1 must have run first). */
export const collectBoards: Collector = async (ctx, cursor) => {
  const filters = new Set((await ctx.repo.listObjects(ctx.caseId, 'J1')).map((f) => f.ref.id));
  if (filters.size === 0) {
    return { coverage: [{ surface: 'J5', found: 0, scanned: 0, reason: 'the person owns no filters, so no board depends on them' }] };
  }
  const c = (cursor as { startAt: number } | undefined) ?? { startAt: 0 };
  const page = await ctx.http.json<Paged<{ id: number; name: string; location?: { projectKey?: string } }>>(
    'jira', 'GET', p`/rest/agile/1.0/board?maxResults=25&startAt=${c.startAt}`);
  const objects: OwnedObject[] = [];
  const coverage: CoverageDelta[] = [];
  for (const b of page.values ?? []) {
    let cfg: { filter?: { id?: string | number } };
    try {
      cfg = await ctx.http.json('jira', 'GET', p`/rest/agile/1.0/board/${b.id}/configuration`);
    } catch (e) {
      if (e instanceof HttpError && (e.denied || e.missing)) {
        coverage.push({ surface: 'J5', found: 0, scanned: 0, status: 'partial', reason: 'some boards\' settings could not be read' });
        continue;
      }
      throw e;
    }
    const fid = cfg.filter?.id !== undefined ? String(cfg.filter.id) : undefined;
    if (!fid || !filters.has(fid)) continue;
    const o: OwnedObject = {
      ref: { surface: 'J5', product: 'jira', id: String(b.id) },
      title: b.name,
      url: `${site(ctx)}/secure/RapidBoard.jspa?rapidView=${b.id}`,
      uses: [{ surface: 'J1', product: 'jira', id: fid }],
      sources: ['REST'],
    };
    if (b.location?.projectKey) o.projectKey = b.location.projectKey;
    objects.push(o);
  }
  coverage.unshift({ surface: 'J5', found: objects.length, scanned: page.values?.length ?? 0 });
  let n = next(page, c.startAt);
  if (n && n.startAt >= CAPS.boards) {
    coverage.push({ surface: 'J5', found: 0, scanned: 0, status: 'partial', reason: `stopped after ${CAPS.boards} boards` });
    n = undefined;
  }
  return { objects, coverage, next: n };
};

interface RoleDetail {
  id: number;
  name: string;
  actors?: Array<{ type?: string; actorUser?: { accountId?: string }; actorGroup?: { groupId?: string; name?: string } }>;
}

/**
 * J11: project roles where the leaver is the only member, for projects the leaver leads or works in.
 * Also records every role's user members (successor evidence S_PROJECT_ROLE).
 */
export const collectRoles: Collector = async (ctx, cursor) => {
  const c = (cursor as { i: number } | undefined) ?? { i: 0 };
  const objs = [...await ctx.repo.listObjects(ctx.caseId, 'J7'), ...await ctx.repo.listObjects(ctx.caseId, 'J9'), ...await ctx.repo.listObjects(ctx.caseId, 'J8')];
  const keys = [...new Set(objs.map((o) => o.projectKey).filter((k): k is string => !!k))].sort();
  const all = keys.slice(0, CAPS.roleProjects);
  const batch = all.slice(c.i, c.i + 3);
  const objects: OwnedObject[] = [];
  const meta: Record<string, unknown> = {};
  let scanned = 0;
  for (const key of batch) {
    const roles = roleIds(await ctx.http.json<Record<string, string>>('jira', 'GET', p`/rest/api/3/project/${key}/role`));
    const members = new Set<string>();
    for (const r of roles) {
      const d = await ctx.http.json<RoleDetail>('jira', 'GET', p`/rest/api/3/project/${key}/role/${r.id}`);
      scanned++;
      const principals: Principal[] = [];
      for (const a of d.actors ?? []) {
        if (a.type === 'atlassian-user-role-actor' && a.actorUser?.accountId) {
          principals.push({ kind: 'user', id: a.actorUser.accountId });
          members.add(a.actorUser.accountId);
        } else if (a.type === 'atlassian-group-role-actor') {
          principals.push({ kind: 'group', id: a.actorGroup?.groupId ?? a.actorGroup?.name ?? '?' });
        }
      }
      if (principals.some((x) => x.kind === 'user' && x.id === ctx.leaverId)) {
        objects.push({
          ref: { surface: 'J11', product: 'jira', id: `${key}:${r.id}` },
          title: `${d.name} role in ${key}`,
          url: `${site(ctx)}/plugins/servlet/project-config/${key}/roles`,
          admins: principals,
          projectKey: key,
          sources: ['REST'],
        });
      }
    }
    meta[`members:${key}`] = [...members].sort();
  }
  const coverage: CoverageDelta[] = [{ surface: 'J11', found: objects.length, scanned }];
  const nextI = c.i + batch.length;
  if (nextI >= all.length && keys.length > all.length) {
    coverage.push({ surface: 'J11', found: 0, scanned: 0, status: 'partial', reason: `roles checked in the first ${CAPS.roleProjects} projects only` });
  }
  const out: JobOutput = { objects, meta, coverage };
  if (nextI < all.length) out.next = { i: nextI };
  return out;
};
