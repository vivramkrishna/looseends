// Jira collectors (plan §11.3): J1 filters, J2 subscriptions, J3 dashboards, J4 gadgets, J5 boards,
// J7 projects, J8 components, J9 open work, J11 project roles. All run as the admin (asUser).
import type { OwnedObject, Principal, Share } from '../../shared/types';
import { HttpError, p } from '../http';
import type { Collector, CollectCtx, CoverageDelta, JobOutput } from './types';

export const CAPS = { dashboards: 1000, projects: 300, boards: 500, issues: 500, roleProjects: 50, userFields: 20, fieldIssues: 50, allFilters: 2000, gadgetDashboards: 300 } as const;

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

/** A gadget's saved settings name its filter as "filter-<id>" (filterId, projectOrFilterId, ...; VERIFY-LOG J4). */
export function gadgetFilterIds(config: unknown): string[] {
  if (!config || typeof config !== 'object') return [];
  return Object.values(config as Record<string, unknown>)
    .map((v) => (typeof v === 'string' ? /^filter-(\d+)$/.exec(v)?.[1] : undefined))
    .filter((v): v is string => !!v);
}

/**
 * J4: dashboards whose gadgets read the leaver's filters. A gadget's filter lives in the public item
 * property `config` (VERIFY-LOG J4). The dashboard is saved with `uses`; the engine decides what breaks.
 */
export const collectGadgets: Collector = async (ctx, cursor) => {
  const filters = new Set((await ctx.repo.listObjects(ctx.caseId, 'J1')).filter((f) => f.ownerId === ctx.leaverId).map((f) => f.ref.id));
  if (filters.size === 0) {
    return { coverage: [{ surface: 'J4', found: 0, scanned: 0, reason: 'the person owns no filters, so no gadget depends on them' }] };
  }
  const known = new Map((await ctx.repo.listObjects(ctx.caseId, 'J3')).map((d) => [d.ref.id, d]));
  const c = (cursor as { startAt: number } | undefined) ?? { startAt: 0 };
  const page = await ctx.http.json<Paged<{ id: string; name: string; owner?: { accountId?: string }; view?: string; sharePermissions?: SharePermission[] }>>(
    'jira', 'GET', p`/rest/api/3/dashboard/search?expand=owner,sharePermissions&maxResults=10&startAt=${c.startAt}`);
  const objects: OwnedObject[] = [];
  const coverage: CoverageDelta[] = [];
  for (const d of page.values ?? []) {
    const used = new Set<string>();
    try {
      const gadgets = await ctx.http.json<{ gadgets?: Array<{ id: number | string }> }>('jira', 'GET', p`/rest/api/3/dashboard/${d.id}/gadget`);
      for (const g of gadgets.gadgets ?? []) {
        let cfg: { value?: unknown };
        try {
          cfg = await ctx.http.json('jira', 'GET', p`/rest/api/3/dashboard/${d.id}/items/${g.id}/properties/config`);
        } catch (e) {
          if (e instanceof HttpError && e.missing) continue; // gadget never configured
          throw e;
        }
        for (const fid of gadgetFilterIds(cfg.value)) if (filters.has(fid)) used.add(fid);
      }
    } catch (e) {
      if (e instanceof HttpError && (e.denied || e.missing)) {
        coverage.push({ surface: 'J4', found: 0, scanned: 0, status: 'partial', reason: 'some dashboards\' gadgets could not be read' });
        continue;
      }
      throw e;
    }
    if (used.size === 0) continue;
    const uses = [...used].sort().map((id) => ({ surface: 'J1' as const, product: 'jira' as const, id }));
    const base: OwnedObject = known.get(String(d.id)) ?? {
      ref: { surface: 'J3', product: 'jira', id: String(d.id) },
      title: d.name,
      url: d.view && d.view.startsWith('http') ? d.view : `${site(ctx)}/jira/dashboards/${d.id}`,
      ...(d.owner?.accountId ? { ownerId: d.owner.accountId } : {}),
      shares: shares(d.sharePermissions),
      sources: ['REST'],
    };
    objects.push({ ...base, uses });
  }
  coverage.unshift({ surface: 'J4', found: objects.length, scanned: page.values?.length ?? 0 });
  let n = next(page, c.startAt);
  if (n && n.startAt >= CAPS.gadgetDashboards) {
    coverage.push({ surface: 'J4', found: 0, scanned: 0, status: 'partial', reason: `checked gadgets on the first ${CAPS.gadgetDashboards} dashboards` });
    n = undefined;
  }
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
  const filters = new Set((await ctx.repo.listObjects(ctx.caseId, 'J1')).filter((f) => f.ownerId === ctx.leaverId).map((f) => f.ref.id));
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

const quoted = (id: string) => `"${id.replace(/"/g, '')}"`;

/** Merge facts into the J9 issue objects already stored (a J9 job may have written the same issue). */
async function mergeIssues(ctx: CollectCtx, found: Map<string, Partial<OwnedObject> & { title: string; projectKey?: string }>): Promise<OwnedObject[]> {
  const existing = new Map((await ctx.repo.listObjects(ctx.caseId, 'J9')).map((o) => [o.ref.id, o]));
  return [...found.entries()].map(([key, add]) => {
    const prev = existing.get(key);
    const base: OwnedObject = prev ?? { ref: { surface: 'J9', product: 'jira', id: key }, title: add.title, url: `${site(ctx)}/browse/${key}`, sources: ['REST'] };
    const out: OwnedObject = { ...base };
    if (add.projectKey && !out.projectKey) out.projectKey = add.projectKey;
    if (add.statusCategory && !out.statusCategory) out.statusCategory = add.statusCategory;
    if (add.userFields) out.userFields = { ...(base.userFields ?? {}), ...add.userFields };
    if (add.approvers) out.approvers = [...new Set([...(base.approvers ?? []), ...add.approvers])];
    return out;
  });
}

const catOf = (k?: string) => (k === 'new' || k === 'indeterminate' || k === 'done' ? k : undefined);

export interface FieldDef { id: string; name: string; schema?: { custom?: string } }

/** A searchable user-picker custom field (single, multi or team-managed "people"). JSM's "Approvers" is left out. */
export const isUserPickerField = (f: FieldDef) =>
  /:(multi)?userpicker$|:people$/.test(f.schema?.custom ?? '') && /^customfield_\d+$/.test(f.id) && f.name !== 'Approvers';

/** J10: open work items whose user-picker fields name the leaver (one JQL per field). */
export const collectUserFields: Collector = async (ctx, cursor) => {
  const c = (cursor as { i: number } | undefined) ?? { i: 0 };
  let fields = await ctx.repo.getMeta<Array<{ id: string; name: string }>>(ctx.caseId, 'j10:fields');
  if (!fields) {
    const all = await ctx.http.json<FieldDef[]>('jira', 'GET', '/rest/api/3/field');
    // JSM's "Approvers" field can't be searched with cf[]; pending approvals are J14's job.
    fields = all.filter(isUserPickerField)
      .slice(0, CAPS.userFields).map((f) => ({ id: f.id, name: f.name }));
    await ctx.repo.putMeta(ctx.caseId, 'j10:fields', fields);
  }
  const batch = fields.slice(c.i, c.i + 3);
  const found = new Map<string, Partial<OwnedObject> & { title: string }>();
  const coverage: CoverageDelta[] = [];
  let scanned = 0;
  for (const f of batch) {
    const num = f.id.replace('customfield_', '');
    let page: { issues?: Array<{ key: string; fields: Record<string, unknown> & { summary?: string; project?: { key?: string }; status?: { statusCategory?: { key?: string } } } }>; nextPageToken?: string };
    try {
      page = await ctx.http.json('jira', 'POST', '/rest/api/3/search/jql', {
        jql: `cf[${num}] = ${quoted(ctx.leaverId)} AND statusCategory != Done`, fields: ['summary', 'project', 'status', f.id], maxResults: CAPS.fieldIssues,
      });
    } catch (e) {
      if (e instanceof HttpError && e.status === 400) { coverage.push({ surface: 'J10', found: 0, scanned: 0, status: 'partial', reason: `field "${f.name}" could not be searched` }); continue; }
      throw e;
    }
    if (page.nextPageToken) coverage.push({ surface: 'J10', found: 0, scanned: 0, status: 'partial', reason: `first ${CAPS.fieldIssues} items for "${f.name}" only` });
    for (const i of page.issues ?? []) {
      scanned++;
      const v = i.fields[f.id];
      const ids = (Array.isArray(v) ? v : v ? [v] : []).map((u) => (u as { accountId?: string }).accountId).filter((x): x is string => !!x);
      const prev = found.get(i.key);
      const entry = prev ?? { title: `${i.key} ${i.fields.summary ?? ''}`.trim(), userFields: {} as Record<string, string[]> };
      entry.userFields = { ...(entry.userFields ?? {}), [f.id]: ids };
      if (i.fields.project?.key) (entry as { projectKey?: string }).projectKey = i.fields.project.key;
      const cat = catOf(i.fields.status?.statusCategory?.key);
      if (cat) entry.statusCategory = cat;
      found.set(i.key, entry);
    }
  }
  const objects = await mergeIssues(ctx, found);
  coverage.unshift({ surface: 'J10', found: objects.length, scanned });
  const nextI = c.i + batch.length;
  return { objects, coverage, ...(nextI < fields.length ? { next: { i: nextI } } : {}) };
};

/** J14: JSM approvals waiting for the leaver. Sites without JSM answer 400: skipped, with Jira's reason. */
export const collectApprovals: Collector = async (ctx) => {
  let page: { issues?: Array<{ key: string; fields: { summary?: string; project?: { key?: string }; status?: { statusCategory?: { key?: string } } } }>; nextPageToken?: string };
  try {
    page = await ctx.http.json('jira', 'POST', '/rest/api/3/search/jql', {
      jql: `approver = ${quoted(ctx.leaverId)} AND approval = pending()`, fields: ['summary', 'project', 'status'], maxResults: 100,
    });
  } catch (e) {
    if (e instanceof HttpError && e.status === 400) return { coverage: [{ surface: 'J14', found: 0, scanned: 0, status: 'skipped', reason: `approvals can't be searched here (${e.excerpt || 'no Jira Service Management'})`, notApplicable: true }] };
    throw e;
  }
  const found = new Map<string, Partial<OwnedObject> & { title: string }>();
  for (const i of page.issues ?? []) {
    const entry: Partial<OwnedObject> & { title: string } = { title: `${i.key} ${i.fields.summary ?? ''}`.trim(), approvers: [ctx.leaverId] };
    if (i.fields.project?.key) entry.projectKey = i.fields.project.key;
    const cat = catOf(i.fields.status?.statusCategory?.key);
    if (cat) entry.statusCategory = cat;
    found.set(i.key, entry);
  }
  const objects = await mergeIssues(ctx, found);
  const coverage: CoverageDelta[] = [{ surface: 'J14', found: objects.length, scanned: objects.length }];
  if (page.nextPageToken) coverage.push({ surface: 'J14', found: 0, scanned: 0, status: 'partial', reason: 'first 100 pending approvals only' });
  return { objects, coverage };
};

/** J13: other people's filters whose JQL names the leaver (they silently return nothing once the account goes). */
export const collectJqlRefs: Collector = async (ctx, cursor) => {
  const c = (cursor as { startAt: number } | undefined) ?? { startAt: 0 };
  const page = await ctx.http.json<Paged<{ id: string; name: string; owner?: { accountId?: string }; jql?: string; viewUrl?: string; subscriptions?: Subscription[] }>>(
    'jira', 'GET', p`/rest/api/3/filter/search?overrideSharePermissions=true&expand=owner,jql,subscriptions&maxResults=100&startAt=${c.startAt}`);
  const values = page.values ?? [];
  const objects: OwnedObject[] = values.filter((f) => f.owner?.accountId && f.owner.accountId !== ctx.leaverId && (f.jql ?? '').includes(ctx.leaverId)).map((f) => ({
    ref: { surface: 'J1', product: 'jira', id: String(f.id) },
    title: f.name,
    url: f.viewUrl ?? `${site(ctx)}/issues/?filter=${f.id}`,
    ownerId: f.owner!.accountId!,
    jql: f.jql!,
    sources: ['REST'],
  }));
  const subs = values.flatMap((f) => subscriptionsOf(f, ctx));
  const coverage: CoverageDelta[] = [
    { surface: 'J13', found: objects.length, scanned: values.length },
    { surface: 'J2', found: subs.length, scanned: values.length },
  ];
  let n = next(page, c.startAt);
  if (n && n.startAt >= CAPS.allFilters) {
    coverage.push({ surface: 'J13', found: 0, scanned: 0, status: 'partial', reason: `checked the first ${CAPS.allFilters} filters` });
    coverage.push({ surface: 'J2', found: 0, scanned: 0, status: 'partial', reason: `checked the first ${CAPS.allFilters} filters` });
    n = undefined;
  }
  return { objects: [...objects, ...subs], coverage, next: n };
};

interface Subscription { id: number | string; user?: { accountId?: string }; group?: { name?: string; groupId?: string } }

/**
 * J2: email subscriptions the leaver set up for a group. They run as the leaver, so the group's
 * emails stop with the account. A subscription only to themselves affects nobody else and is skipped.
 * filter/search returns `subscriptions` as an array; filter/{id} wraps it in `items`.
 */
export function subscriptionsOf(f: { id: string; name: string; viewUrl?: string; subscriptions?: Subscription[] | { items?: Subscription[] } }, ctx: CollectCtx): OwnedObject[] {
  const list = Array.isArray(f.subscriptions) ? f.subscriptions : f.subscriptions?.items ?? [];
  return list.filter((s) => s.user?.accountId === ctx.leaverId && (s.group?.name || s.group?.groupId)).map((s) => ({
    ref: { surface: 'J2', product: 'jira', id: `${f.id}:${s.id}` },
    title: `Email of "${f.name}" to ${s.group!.name ?? s.group!.groupId}`,
    url: f.viewUrl ?? `${site(ctx)}/issues/?filter=${f.id}`,
    ownerId: ctx.leaverId,
    uses: [{ surface: 'J1', product: 'jira', id: String(f.id) }],
    sources: ['REST'],
  }));
}

interface NotificationScheme { id: number | string; name: string; notificationSchemeEvents?: Array<{ event?: { id?: number; name?: string }; notifications?: Array<{ notificationType?: string; parameter?: string; user?: { accountId?: string } }> }> }

/**
 * J16: notification scheme events that email the leaver by name, and issue security levels that list them
 * (the level goes dark if they are its only holder). Report only; changing schemes is an admin's call.
 */
export const collectSchemes: Collector = async (ctx, cursor) => {
  const c = (cursor as { startAt: number } | undefined) ?? { startAt: 0 };
  const page = await ctx.http.json<Paged<NotificationScheme>>('jira', 'GET', p`/rest/api/3/notificationscheme?expand=all&maxResults=25&startAt=${c.startAt}`);
  const objects: OwnedObject[] = [];
  for (const sc of page.values ?? []) {
    for (const ev of sc.notificationSchemeEvents ?? []) {
      const named = (ev.notifications ?? []).some((n) => n.notificationType === 'User' && (n.user?.accountId ?? n.parameter) === ctx.leaverId);
      if (!named) continue;
      objects.push({
        ref: { surface: 'J16', product: 'jira', id: `ns:${sc.id}:${ev.event?.id ?? '?'}` },
        title: `"${ev.event?.name ?? 'event'}" emails in "${sc.name}"`,
        url: `${site(ctx)}/secure/admin/EditNotifications!default.jspa?schemeId=${sc.id}`,
        admins: [{ kind: 'user', id: ctx.leaverId }],
        sources: ['REST'],
      });
    }
  }
  const coverage: CoverageDelta[] = [{ surface: 'J16', found: objects.length, scanned: page.values?.length ?? 0 }];
  const n = next(page, c.startAt);
  if (n) return { objects, coverage, next: n };
  // Last page of notification schemes: security levels in one pass (few per site).
  const members = await ctx.http.json<Paged<{ issueSecurityLevelId?: string | number; issueSecuritySchemeId?: string | number; holder?: { type?: string; parameter?: string; value?: string } }>>(
    'jira', 'GET', '/rest/api/3/issuesecurityschemes/level/member?maxResults=1000');
  const byLevel = new Map<string, { scheme: string; holders: Principal[] }>();
  for (const m of members.values ?? []) {
    const lvl = String(m.issueSecurityLevelId ?? '?');
    const t = m.holder?.type ?? '';
    const v = m.holder?.parameter ?? m.holder?.value ?? '';
    const pr: Principal = t === 'user' ? { kind: 'user', id: v } : t === 'group' ? { kind: 'group', id: v || 'group' } : { kind: 'role', id: `${t}:${v}` };
    const e = byLevel.get(lvl) ?? { scheme: String(m.issueSecuritySchemeId ?? ''), holders: [] };
    e.holders.push(pr);
    byLevel.set(lvl, e);
  }
  const mine = [...byLevel].filter(([, e]) => e.holders.some((h) => h.kind === 'user' && h.id === ctx.leaverId));
  const names = new Map<string, string>();
  if (mine.length > 0) {
    try {
      const lv = await ctx.http.json<Paged<{ id: string | number; name?: string }>>('jira', 'GET', '/rest/api/3/issuesecurityschemes/level?maxResults=1000');
      for (const l of lv.values ?? []) if (l.name) names.set(String(l.id), l.name);
    } catch { /* names are cosmetic */ }
  }
  for (const [lvl, e] of mine) {
    objects.push({
      ref: { surface: 'J16', product: 'jira', id: `isl:${lvl}` },
      title: `Security level "${names.get(lvl) ?? lvl}"${e.scheme ? ` (scheme ${e.scheme})` : ''}`,
      url: `${site(ctx)}/secure/admin/ViewIssueSecuritySchemes.jspa`,
      admins: e.holders,
      sources: ['REST'],
    });
  }
  coverage[0]!.found = objects.length;
  if (members.isLast === false) coverage.push({ surface: 'J16', found: 0, scanned: 0, status: 'partial', reason: 'checked the first 1000 security level members' });
  return { objects, coverage };
};

interface PermissionScheme { id: number | string; name: string; permissions?: Array<{ permission: string; holder?: { type?: string; parameter?: string; value?: string } }> }

/** J12: permission grants made to the leaver as a person (no group or role behind them). */
export const collectPermissionGrants: Collector = async (ctx) => {
  const res = await ctx.http.json<{ permissionSchemes?: PermissionScheme[] }>('jira', 'GET', '/rest/api/3/permissionscheme?expand=permissions');
  const objects: OwnedObject[] = [];
  let scanned = 0;
  for (const scheme of res.permissionSchemes ?? []) {
    const byPerm = new Map<string, Principal[]>();
    for (const g of scheme.permissions ?? []) {
      scanned++;
      const t = g.holder?.type ?? '';
      const v = g.holder?.value ?? g.holder?.parameter ?? '';
      const pr: Principal = t === 'user' ? { kind: 'user', id: v } : t === 'group' ? { kind: 'group', id: v || 'group' } : { kind: 'role', id: `${t}:${v}` };
      byPerm.set(g.permission, [...(byPerm.get(g.permission) ?? []), pr]);
    }
    for (const [perm, holders] of byPerm) {
      if (!holders.some((h) => h.kind === 'user' && h.id === ctx.leaverId)) continue;
      objects.push({
        ref: { surface: 'J12', product: 'jira', id: `${scheme.id}:${perm}` },
        title: `${perm.replace(/_/g, ' ').toLowerCase()} in "${scheme.name}"`,
        url: `${site(ctx)}/secure/admin/EditPermissions!default.jspa?schemeId=${scheme.id}`,
        admins: holders,
        sources: ['REST'],
      });
    }
  }
  return { objects, coverage: [{ surface: 'J12', found: objects.length, scanned }] };
};
