// A small stateful fake of the Jira REST endpoints Loose Ends uses, for collector, adapter and
// service tests. Response shapes follow the sanitized fixtures in test/fixtures/api.
import type { RawResponse, Transport } from '../../src/forge/http';

export interface FakeUser { accountId: string; displayName: string; active: boolean; accountType: string }
export interface FakeFilter { id: string; name: string; owner: string; jql: string; shares: unknown[]; subscriptions?: Array<{ id: number; user: string; group?: string }> }
export interface FakeDashboard { id: string; name: string; owner: string; shares: unknown[]; gadgets?: Array<{ id: number; config?: Record<string, string> }> }
export interface FakeProject { key: string; name: string; lead: string; assigneeType: string; roles: Record<string, { name: string; users: string[]; groups: string[] }> }
export interface FakeComponent { id: string; name: string; project: string; lead?: string; assigneeType: string }
export interface FakeIssue {
  key: string; summary: string; project: string; assignee?: string; status: 'new' | 'indeterminate' | 'done'; priority: string; components: string[]; comments: string[];
  /** customfield id -> account ids; `multi` lists the multi-user fields */
  userFields?: Record<string, string[]>; approvers?: string[]; labels?: string[]; duedate?: string; description?: unknown; issueType?: string;
}
export interface FakeField { id: string; name: string; custom: string; multi: boolean }
export interface FakeScheme { id: number; name: string; grants: Array<{ id?: number; permission: string; type: string; value: string }> }
export interface FakeBoard { id: number; name: string; filterId: string; projectKey: string }
export interface FakePage {
  id: string; title: string; spaceId: string; ownerId: string; authorId: string; body: string; version: number;
  labels: string[]; parentId?: string; editors: string[]; read: string[]; update: string[]; history: string[];
}
export interface FakeSpace { id: string; key: string; name: string; type: 'global' | 'personal'; ownerId?: string; homepageId: string; admins: string[]; adminGroups: string[]; viewers: string[] }
export interface FakeTask { id: string; pageId: string; assignee: string; status: 'incomplete' | 'complete'; text: string }
export interface FakeConfluence { pages: FakePage[]; spaces: FakeSpace[]; tasks: FakeTask[]; caller: string; boards?: Array<{ id: string; type: 'whiteboard' | 'database'; title: string; ownerId: string; contributors: string[]; restricted?: boolean }> }

export interface FakeSite {
  users: FakeUser[];
  filters: FakeFilter[];
  dashboards: FakeDashboard[];
  projects: FakeProject[];
  components: FakeComponent[];
  issues: FakeIssue[];
  boards: FakeBoard[];
  properties: Record<string, unknown>;
  fields?: FakeField[];
  schemes?: FakeScheme[];
  comments?: Array<{ key: string; body: unknown }>;
  /** J16: notification schemes ({event -> notified account ids}) and security level members. */
  notificationSchemes?: Array<{ id: number; name: string; events: Record<string, string[]> }>;
  securityMembers?: Array<{ level: string; scheme: string; type: string; value: string }>;
  /** JSM Assets: User-type attribute names and the objects whose attribute holds a person. */
  assets?: { attrs: string[]; objects: Array<{ id: string; label: string; type: string; attr: string; user: string }> };
  /** No Jira Service Management: approvals JQL is a 400, like Jira answers. */
  noJsm?: boolean;
  confluence: boolean;
  wiki?: FakeConfluence;
  calls: string[];
  /** Force a status for paths matching this regex (e.g. 403 on dashboards). */
  failures: Array<{ match: RegExp; status: number; times?: number }>;
}

const res = (status: number, body?: unknown, headers: Record<string, string> = {}): RawResponse => ({
  status,
  headers: { get: (n: string) => headers[n] ?? null },
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
});

const user = (s: FakeSite, id?: string) => (id ? s.users.find((u) => u.accountId === id) : undefined);
const userBody = (u?: FakeUser) => (u ? { accountId: u.accountId, displayName: u.displayName, active: u.active, accountType: u.accountType, emailAddress: 'x@example.com' } : null);

function page<T>(all: T[], startAt: number, max: number) {
  const values = all.slice(startAt, startAt + max);
  return { startAt, maxResults: max, total: all.length, isLast: startAt + values.length >= all.length, values };
}

export function fakeSite(init: Partial<FakeSite> = {}): FakeSite {
  return { users: [], filters: [], dashboards: [], projects: [], components: [], issues: [], boards: [], properties: {}, confluence: false, calls: [], failures: [], ...init };
}

export function fakeTransport(s: FakeSite): Transport {
  return async (product, principal, method, path, body) => {
    s.calls.push(`${principal} ${method} ${path}`);
    const fail = s.failures.find((f) => f.match.test(path) && (f.times === undefined || f.times > 0));
    if (fail) {
      if (fail.times !== undefined) fail.times--;
      return res(fail.status, { errorMessages: [`forced ${fail.status}`] });
    }
    const url = new URL(`https://x${path}`);
    const q = url.searchParams;
    const seg = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const num = (k: string, d: number) => Number(q.get(k) ?? d);
    const b = body as Record<string, unknown> | undefined;

    if (product === 'confluence') {
      if (!s.confluence) return res(404);
      if (!s.wiki) return res(200, { results: [] });
      return confluenceRoute(s.wiki, method, url, q, b ?? body);
    }
    if (url.pathname === '/rest/servicedeskapi/assets/workspace') return s.assets ? res(200, { values: [{ workspaceId: 'ws-1' }] }) : res(404);
    if (seg[0] === 'jsm' && s.assets) {
      const rest = seg.slice(5).join('/'); // after jsm/assets/workspace/{id}/v1
      if (rest === 'objectschema/list') return res(200, { values: [{ id: '1' }] });
      if (rest === 'objectschema/1/attributes') return res(200, [{ name: 'Name', type: 0 }, ...s.assets.attrs.map((name) => ({ name, type: 2 }))]);
      if (rest === 'object/aql' && method === 'POST') {
        const m = /^"(.*)" = "(.*)"$/.exec(String(b?.qlQuery ?? ''));
        const hits = s.assets.objects.filter((o) => m && o.attr === m[1] && o.user === m[2]);
        const pg = page(hits.map((o) => ({ id: o.id, objectKey: `LEA-${o.id}`, label: o.label, objectType: { id: '9', name: o.type, objectSchemaId: '1' }, attributes: [{ objectAttributeValues: [{ displayValue: 'Name (x@example.com)' }] }] })), num('startAt', 0), num('maxResults', 50));
        return res(200, { values: pg.values, isLast: pg.isLast, total: hits.length });
      }
      return res(404);
    }
    const p = seg.slice(3).join('/'); // after rest/api/3 (or rest/agile/1.0)

    if (seg[1] === 'agile') {
      if (p === 'board') return res(200, page(s.boards.map((x) => ({ id: x.id, name: x.name, location: { projectKey: x.projectKey } })), num('startAt', 0), num('maxResults', 50)));
      const m = /^board\/(\d+)\/configuration$/.exec(p);
      if (m) { const bd = s.boards.find((x) => x.id === Number(m[1])); return bd ? res(200, { filter: { id: bd.filterId } }) : res(404); }
      return res(404);
    }
    if (p === 'user' && method === 'GET') { const u = user(s, q.get('accountId') ?? ''); return u ? res(200, userBody(u)) : res(404); }
    if (p === 'user/search') {
      const qq = (q.get('query') ?? '').toLowerCase();
      return res(200, s.users.filter((u) => u.displayName.toLowerCase().includes(qq)).map(userBody));
    }
    if (p === 'user/bulk') return res(200, { values: q.getAll('accountId').map((id) => userBody(user(s, id))).filter(Boolean), isLast: true });
    if (p === 'serverInfo') return res(200, { baseUrl: 'https://fake.atlassian.net' });
    if (p === 'myself') return res(200, { accountId: principal === 'app' ? 'acc-app' : 'acc-admin' });
    if (p === 'user/assignable/search') {
      const pr = s.projects.find((x) => x.key === q.get('project'));
      const id = q.get('accountId') ?? '';
      const ok = !!pr && Object.values(pr.roles).some((r) => r.users.includes(id) || r.groups.length > 0);
      return res(200, ok ? [userBody(user(s, id))] : []);
    }
    if (p === 'filter/search') {
      const owner = q.get('accountId');
      const visible = s.filters.filter((f) => (!owner || f.owner === owner) && (q.get('overrideSharePermissions') === 'true' || f.shares.length > 0));
      return res(200, page(visible.map((f) => ({ id: f.id, name: f.name, owner: userBody(user(s, f.owner)), jql: f.jql, sharePermissions: f.shares, viewUrl: `https://fake/issues/?filter=${f.id}`, ...((q.get('expand') ?? '').includes('subscriptions') ? { subscriptions: (f.subscriptions ?? []).map((x) => ({ id: x.id, user: userBody(user(s, x.user)), ...(x.group ? { group: { name: x.group } } : {}) })) } : {}) })), num('startAt', 0), num('maxResults', 50)));
    }
    let m = /^filter\/(\d+)(\/owner)?$/.exec(p);
    if (m) {
      const f = s.filters.find((x) => x.id === m![1]);
      if (!f) return res(404);
      // Like Jira: someone else's private filter is invisible to an admin without overrideSharePermissions.
      if (!m[2] && f.shares.length === 0 && f.owner !== 'acc-admin' && q.get('overrideSharePermissions') !== 'true') return res(404, { errorMessages: ['The selected filter is not available to you'] });
      if (m[2] && method === 'PUT') { if (!user(s, b?.accountId as string)?.active) return res(400, { errorMessages: ['inactive'] }); f.owner = b!.accountId as string; return res(204); }
      return res(200, { id: f.id, owner: userBody(user(s, f.owner)) });
    }
    if (p === 'dashboard/search') return res(200, page(s.dashboards.filter((d) => d.shares.length > 0).map((d) => ({ id: d.id, name: d.name, owner: userBody(user(s, d.owner)), sharePermissions: d.shares, view: `https://fake/jira/dashboards/${d.id}` })), num('startAt', 0), num('maxResults', 50)));
    if (p === 'dashboard/bulk/edit' && method === 'PUT') {
      const errs: Record<string, unknown> = {};
      for (const id of b!.entityIds as string[]) {
        const d = s.dashboards.find((x) => x.id === String(id));
        if (!d || b!.extendAdminPermissions !== true) errs[id] = { errorMessages: ['does not exist or no access'] };
        else d.owner = (b!.changeOwnerDetails as { newOwner: string }).newOwner;
      }
      return res(200, { action: 'changeOwner', entityErrors: errs });
    }
    m = /^dashboard\/(\d+)\/gadget$/.exec(p);
    if (m) { const d = s.dashboards.find((x) => x.id === m![1]); return d ? res(200, { gadgets: (d.gadgets ?? []).map((g) => ({ id: g.id })) }) : res(404); }
    m = /^dashboard\/(\d+)\/items\/(\d+)\/properties\/config$/.exec(p);
    if (m) {
      const g = s.dashboards.find((x) => x.id === m![1])?.gadgets?.find((x) => x.id === Number(m![2]));
      return g?.config ? res(200, { key: 'config', value: g.config }) : res(404);
    }
    m = /^dashboard\/(\d+)$/.exec(p);
    if (m) { const d = s.dashboards.find((x) => x.id === m![1]); return d ? res(200, { id: d.id, owner: userBody(user(s, d.owner)) }) : res(404); }
    if (p === 'project/search') return res(200, page(s.projects.map((x) => ({ id: x.key, key: x.key, name: x.name, lead: userBody(user(s, x.lead)) })), num('startAt', 0), num('maxResults', 50)));
    m = /^project\/([A-Z0-9]+)$/.exec(p);
    if (m) {
      const pr = s.projects.find((x) => x.key === m![1]);
      if (!pr) return res(404);
      if (method === 'PUT') { pr.lead = b!.leadAccountId as string; return res(200, {}); }
      return res(200, { key: pr.key, lead: userBody(user(s, pr.lead)), assigneeType: pr.assigneeType, roles: Object.fromEntries(Object.entries(pr.roles).map(([id, r]) => [r.name, `https://fake/rest/api/3/project/${pr.key}/role/${id}`])) });
    }
    m = /^project\/([A-Z0-9]+)\/components$/.exec(p);
    if (m) return res(200, s.components.filter((c) => c.project === m![1]).map((c) => ({ id: c.id, name: c.name, lead: userBody(user(s, c.lead)), assigneeType: c.assigneeType })));
    m = /^project\/([A-Z0-9]+)\/role$/.exec(p);
    if (m) { const pr = s.projects.find((x) => x.key === m![1]); return pr ? res(200, Object.fromEntries(Object.entries(pr.roles).map(([id, r]) => [r.name, `https://fake/rest/api/3/project/${pr.key}/role/${id}`]))) : res(404); }
    m = /^project\/([A-Z0-9]+)\/role\/(\d+)$/.exec(p);
    if (m) {
      const r = s.projects.find((x) => x.key === m![1])?.roles[m[2]!];
      if (!r) return res(404);
      if (method === 'POST') { for (const u of b!.user as string[]) if (!r.users.includes(u)) r.users.push(u); }
      if (method === 'DELETE') { r.users = r.users.filter((u) => u !== q.get('user')); return res(204); }
      return res(200, { id: Number(m[2]), name: r.name, actors: [
        ...r.users.map((u) => ({ type: 'atlassian-user-role-actor', actorUser: { accountId: u } })),
        ...r.groups.map((g) => ({ type: 'atlassian-group-role-actor', actorGroup: { name: g, groupId: g } })),
      ] });
    }
    m = /^component\/(\d+)$/.exec(p);
    if (m) {
      const c = s.components.find((x) => x.id === m![1]);
      if (!c) return res(404);
      if (method === 'PUT') { c.lead = b!.leadAccountId as string; return res(200, {}); }
      return res(200, { id: c.id, lead: userBody(user(s, c.lead)) });
    }
    if (p === 'search/jql') {
      const jql = String(b!.jql);
      const who = /assignee = "([^"]+)"/.exec(jql)?.[1];
      const cf = /cf\[(\d+)\] = "([^"]+)"/.exec(jql);
      const appr = /approver = "([^"]+)"/.exec(jql)?.[1];
      if (appr && s.noJsm) return res(400, { errorMessages: ["Field 'approver' does not exist or you do not have permission to view it."] });
      const label = /labels = "([^"]+)"/.exec(jql)?.[1];
      const open = cf ? s.issues.filter((i) => (i.userFields?.[`customfield_${cf[1]}`] ?? []).includes(cf[2]!) && i.status !== 'done')
        : appr ? s.issues.filter((i) => (i.approvers ?? []).includes(appr))
          : label ? s.issues.filter((i) => (i.labels ?? []).includes(label) && jql.includes(i.summary.slice(0, 20)))
            : s.issues.filter((i) => i.assignee === who && i.status !== 'done');
      const start = Number(b!.nextPageToken ?? 0);
      const max = Number(b!.maxResults ?? 50);
      const slice = open.slice(start, start + max);
      const more = start + slice.length < open.length;
      const fieldDefs = s.fields ?? [];
      return res(200, {
        issues: slice.map((i) => ({ key: i.key, fields: {
          summary: i.summary, status: { statusCategory: { key: i.status } }, priority: { name: i.priority }, duedate: null,
          project: { key: i.project }, components: i.components.map((id) => ({ id })), labels: i.labels ?? [], watches: { watchCount: 1 },
          comment: { comments: i.comments.map((a) => ({ author: { accountId: a } })) },
          ...Object.fromEntries(fieldDefs.map((f) => {
            const ids = i.userFields?.[f.id] ?? [];
            return [f.id, f.multi ? ids.map((accountId) => ({ accountId })) : ids[0] ? { accountId: ids[0] } : null];
          })),
        } })),
        ...(more ? { nextPageToken: String(start + slice.length) } : {}),
        isLast: !more,
      });
    }
    if (p === 'field') return res(200, (s.fields ?? []).map((f) => ({ id: f.id, name: f.name, schema: { custom: f.custom } })));
    const ps = /^permissionscheme\/(\d+)\/permission(?:\/(\d+))?$/.exec(p);
    if (ps) {
      const sc = (s.schemes ?? []).find((x) => x.id === Number(ps![1]));
      if (!sc) return res(404);
      if (method === 'POST') {
        const h = b!.holder as { type: string; parameter?: string };
        if (h.type === 'user' && !h.parameter) return res(400, { errorMessages: ['null is not a valid account ID'] });
        const id = 50000 + sc.grants.length;
        sc.grants.push({ id, permission: b!.permission as string, type: h.type, value: h.parameter ?? '' });
        return res(201, { id });
      }
      if (method === 'DELETE') { sc.grants = sc.grants.filter((g) => g.id !== Number(ps![2])); return res(204); }
      return res(200, { permissions: sc.grants.map((g, i) => ({ id: g.id ?? 40000 + i, permission: g.permission, holder: { type: g.type, parameter: g.value, value: g.value } })) });
    }

    if (p === 'notificationscheme') {
      return res(200, page((s.notificationSchemes ?? []).map((sc) => ({ id: sc.id, name: sc.name, notificationSchemeEvents: Object.entries(sc.events).map(([name, ids], i) => ({ event: { id: i + 1, name }, notifications: [{ notificationType: 'Reporter' }, ...ids.map((id) => ({ notificationType: 'User', parameter: id, user: { accountId: id } }))] })) })), num('startAt', 0), num('maxResults', 50)));
    }
    if (p === 'issuesecurityschemes/level/member') return res(200, { isLast: true, values: (s.securityMembers ?? []).map((m) => ({ issueSecurityLevelId: m.level, issueSecuritySchemeId: m.scheme, holder: { type: m.type, parameter: m.value } })) });
    if (p === 'issuesecurityschemes/level') return res(200, { isLast: true, values: [...new Set((s.securityMembers ?? []).map((m) => m.level))].map((id) => ({ id, name: `Level ${id}` })) });
    if (p === 'permissionscheme') {
      return res(200, { permissionSchemes: (s.schemes ?? []).map((sc) => ({ id: sc.id, name: sc.name, permissions: sc.grants.map((g) => ({ permission: g.permission, holder: { type: g.type, parameter: g.value, value: g.value } })) })) });
    }
    if (p === 'issue' && method === 'POST') {
      const f = b!.fields as { project: { key: string }; summary: string; assignee?: { accountId: string } | null; labels?: string[]; duedate?: string; description?: unknown };
      const key = `${f.project.key}-${100 + s.issues.length}`;
      s.issues.push({ key, summary: f.summary, project: f.project.key, ...(f.assignee ? { assignee: f.assignee.accountId } : {}), status: 'new', priority: 'Medium', components: [], comments: [], labels: f.labels ?? [], ...(f.duedate ? { duedate: f.duedate } : {}), description: f.description });
      return res(201, { key });
    }
    if (p === 'search/approximate-count') {
      const jql = String(b!.jql);
      const who = /assignee = "([^"]+)"/.exec(jql)?.[1];
      const proj = /project = "([^"]+)"/.exec(jql)?.[1];
      const comp = /component = (\d+)/.exec(jql)?.[1];
      return res(200, { count: s.issues.filter((i) => i.assignee === who && (!proj || i.project === proj) && (!comp || i.components.includes(comp)) && (proj || comp ? true : i.status !== 'done')).length });
    }
    m = /^issue\/([A-Z0-9]+-\d+)(\/assignee|\/comment|\/properties\/(.+))?$/.exec(p);
    if (m) {
      const i = s.issues.find((x) => x.key === m![1]);
      if (!i) return res(404);
      if (m[3]) { s.properties[`${i.key}/${m[3]}`] = b; return res(200, {}); }
      if (m[2] === '/comment') { (s.comments ??= []).push({ key: i.key, body: b!.body }); return res(201, {}); }
      if (!m[2] && method === 'PUT') {
        const body = b as { fields?: Record<string, { accountId: string }>; update?: Record<string, Array<{ remove?: { accountId: string }; add?: { accountId: string } }>> };
        i.userFields ??= {};
        for (const [fid, v] of Object.entries(body.fields ?? {})) {
          if (fid === 'assignee') { if (!user(s, v.accountId)?.active) return res(400, { errors: { assignee: 'inactive' } }); i.assignee = v.accountId; } else i.userFields[fid] = [v.accountId];
        }
        for (const [fid, ops] of Object.entries(body.update ?? {})) {
          let ids = i.userFields[fid] ?? [];
          for (const op of ops) { if (op.remove) ids = ids.filter((x) => x !== op.remove!.accountId); if (op.add && !ids.includes(op.add.accountId)) ids = [...ids, op.add.accountId]; }
          i.userFields[fid] = ids;
        }
        return res(204);
      }
      const want = (q.get('fields') ?? '').split(',');
      const fieldDefs = (s.fields ?? []).filter((f) => want.includes(f.id));
      const basic = {
        ...(want.includes('project') ? { project: { key: i.project } } : {}),
        ...(want.includes('issuetype') ? { issuetype: { id: i.issueType === 'Offboarding' ? '10050' : '10001', name: i.issueType ?? 'Task' } } : {}),
      };
      if (fieldDefs.length > 0 || Object.keys(basic).length > 0) {
        return res(200, { key: i.key, fields: { ...basic, ...Object.fromEntries(fieldDefs.map((f) => {
          const ids = i.userFields?.[f.id] ?? [];
          return [f.id, f.multi ? ids.map((accountId) => ({ accountId })) : ids[0] ? { accountId: ids[0] } : null];
        })) } });
      }
      if (m[2] === '/assignee' && method === 'PUT') { i.assignee = b!.accountId as string; return res(204); }
      return res(200, { key: i.key, fields: { assignee: i.assignee ? userBody(user(s, i.assignee)) : null } });
    }
    return res(404, { errorMessages: [`fake: no route ${method} ${path}`] });
  };
}

/** The demo layout from plan §18.2 (Jira part), with the leaver L and successor Maya. */
export function demoSite(): FakeSite {
  const L = 'acc-leaver';
  return fakeSite({
    users: [
      { accountId: L, displayName: 'Lee Leaver', active: true, accountType: 'atlassian' },
      { accountId: 'acc-maya', displayName: 'Maya', active: true, accountType: 'atlassian' },
      { accountId: 'acc-priya', displayName: 'Priya', active: true, accountType: 'atlassian' },
      { accountId: 'acc-admin', displayName: 'Admin', active: true, accountType: 'atlassian' },
      { accountId: 'acc-app', displayName: 'Loose Ends', active: true, accountType: 'app' },
    ],
    projects: [
      { key: 'LEOPS', name: 'Loose Ends Demo Ops', lead: L, assigneeType: 'PROJECT_LEAD', roles: {
        '10002': { name: 'Administrators', users: [L], groups: [] },
        '10003': { name: 'Member', users: ['acc-maya'], groups: [] },
      } },
      { key: 'OTHER', name: 'Other', lead: 'acc-priya', assigneeType: 'UNASSIGNED', roles: { '10002': { name: 'Administrators', users: ['acc-priya'], groups: ['admins'] } } },
    ],
    components: [
      { id: '10100', name: 'Payments', project: 'LEOPS', lead: L, assigneeType: 'COMPONENT_LEAD' },
      { id: '10101', name: 'Onboarding', project: 'LEOPS', lead: L, assigneeType: 'PROJECT_DEFAULT' },
      { id: '10102', name: 'Infra', project: 'OTHER', lead: 'acc-priya', assigneeType: 'COMPONENT_LEAD' },
    ],
    filters: [
      { id: '20001', name: 'LEOPS open payments', owner: L, jql: 'project = LEOPS', shares: [{ type: 'project', project: { key: 'LEOPS', id: '1' } }] },
      { id: '20002', name: 'My triage (private)', owner: L, jql: 'assignee = currentUser()', shares: [] },
      { id: '20003', name: 'Exec weekly', owner: L, jql: 'project = LEOPS', shares: [{ type: 'loggedin' }] },
      { id: '20004', name: 'Priya filter', owner: 'acc-priya', jql: 'project = OTHER', shares: [] },
    ],
    dashboards: [
      { id: '30001', name: 'Exec overview', owner: L, shares: [{ type: 'loggedin' }] },
      { id: '30002', name: 'Priya dash', owner: 'acc-priya', shares: [{ type: 'loggedin' }] },
    ],
    boards: [
      { id: 1, name: 'LEOPS Kanban', filterId: '20001', projectKey: 'LEOPS' },
      { id: 2, name: 'Other board', filterId: '20004', projectKey: 'OTHER' },
    ],
    issues: [
      { key: 'LEOPS-1', summary: 'Fix payment retries', project: 'LEOPS', assignee: L, status: 'indeterminate', priority: 'Highest', components: ['10100'], comments: ['acc-maya', 'acc-maya'] },
      { key: 'LEOPS-2', summary: 'Rotate keys', project: 'LEOPS', assignee: L, status: 'new', priority: 'High', components: [], comments: [] },
      { key: 'LEOPS-3', summary: 'Old done item', project: 'LEOPS', assignee: L, status: 'done', priority: 'Low', components: [], comments: [] },
      { key: 'LEOPS-4', summary: 'Maya item', project: 'LEOPS', assignee: 'acc-maya', status: 'new', priority: 'Medium', components: ['10100'], comments: [] },
      { key: 'LEOPS-5', summary: 'Offboard: Lee Leaver', project: 'LEOPS', assignee: 'acc-admin', status: 'new', priority: 'Medium', components: [], comments: [] },
    ],
  });
}

/** Confluence: v2 pages/spaces/tasks, v1 search (CQL subset), restrictions, labels, permission check. */
function confluenceRoute(w: FakeConfluence, method: string, url: URL, q: URLSearchParams, b: unknown): RawResponse {
  const path = url.pathname.replace(/^\/wiki/, '');
  const pageById = (id: string) => w.pages.find((x) => x.id === id);
  const visible = (pg: FakePage) => pg.read.length === 0 || pg.read.includes(w.caller);
  let m: RegExpExecArray | null;
  if (path === '/rest/api/search' && (q.get('cql') ?? '').startsWith('type in (whiteboard, database)')) {
    const who = /contributor = "([^"]+)"/.exec(q.get('cql') ?? '')?.[1] ?? '';
    const hits = (w.boards ?? []).filter((x) => x.contributors.includes(who));
    const start = Number(q.get('start') ?? 0);
    const limit = Number(q.get('limit') ?? 25);
    const slice = hits.slice(start, start + limit);
    return res(200, { results: slice.map((x) => ({ content: { id: x.id, type: x.type } })), size: slice.length, _links: start + limit < hits.length ? { next: 'n' } : {} });
  }
  const bd = /^\/api\/v2\/(whiteboards|databases)\/(\d+)$/.exec(path);
  if (bd) {
    const x = (w.boards ?? []).find((y) => y.id === bd[2] && `${y.type}s` === bd[1]);
    if (!x) return res(404);
    return x.restricted ? res(403) : res(200, { id: x.id, title: x.title, ownerId: x.ownerId });
  }
  if (path === '/rest/api/search') {
    const cql = q.get('cql') ?? '';
    const who = /"([^"]+)"/.exec(cql)?.[1] ?? '';
    const hits = w.pages.filter(visible).filter((pg) => (cql.startsWith('mention')
      ? pg.body.includes(`ri:account-id="${who}"`)
      : cql.includes('lastmodified') ? pg.editors.includes(who) && w.spaces.find((x) => x.id === pg.spaceId)?.key === /space = "([^"]+)"/.exec(cql)?.[1]
      : pg.authorId === who || pg.editors.includes(who)));
    const start = Number(q.get('start') ?? 0);
    const limit = Number(q.get('limit') ?? 25);
    const slice = hits.slice(start, start + limit);
    return res(200, { results: slice.map((pg) => ({ content: { id: pg.id, type: 'page', title: pg.title } })), size: slice.length, totalSize: hits.length, _links: start + limit < hits.length ? { next: '/rest/api/search?next' } : {} });
  }
  if (path === '/api/v2/pages' && method === 'POST') {
    const body = b as { spaceId: string; title: string; body: { value: string }; parentId?: string };
    const pg: FakePage = { id: String(9000 + w.pages.length), title: body.title, spaceId: body.spaceId, ownerId: w.caller, authorId: w.caller, body: body.body.value, version: 1, labels: [], editors: [w.caller], read: [], update: [], history: [w.caller], ...(body.parentId ? { parentId: body.parentId } : {}) };
    w.pages.push(pg);
    return res(200, { id: pg.id, _links: { webui: `/spaces/x/pages/${pg.id}` } });
  }
  if ((m = /^\/api\/v2\/pages\/(\d+)$/.exec(path))) {
    const pg = pageById(m[1]!);
    if (!pg || !visible(pg)) return res(404);
    if (method === 'PUT') {
      const body = b as { ownerId?: string; title: string; body: { value: string }; version: { number: number } };
      if (body.version.number !== pg.version + 1) return res(409, { message: 'version conflict' });
      pg.version = body.version.number; pg.title = body.title; pg.body = body.body.value; pg.history.push(w.caller);
      if (body.ownerId) pg.ownerId = body.ownerId;
      return res(200, { id: pg.id, _links: { webui: `/spaces/x/pages/${pg.id}` } });
    }
    return res(200, { id: pg.id, title: pg.title, status: 'current', ownerId: pg.ownerId, authorId: pg.authorId, spaceId: pg.spaceId, parentId: pg.parentId ?? null,
      version: { number: pg.version }, body: q.get('body-format') === 'storage' ? { storage: { value: pg.body } } : {}, _links: { webui: `/spaces/x/pages/${pg.id}`, base: 'https://fake.atlassian.net/wiki' } });
  }
  if ((m = /^\/api\/v2\/pages\/(\d+)\/(labels|children|versions)$/.exec(path))) {
    const pg = pageById(m[1]!);
    if (!pg) return res(404);
    if (m[2] === 'labels') return res(200, { results: pg.labels.map((name) => ({ name })) });
    if (m[2] === 'children') return res(200, { results: w.pages.filter((x) => x.parentId === pg.id).map((x) => ({ id: x.id })) });
    return res(200, { results: pg.history.map((a, i) => ({ number: i + 1, authorId: a })) });
  }
  if ((m = /^\/rest\/api\/content\/(\d+)\/restriction(\/byOperation)?$/.exec(path))) {
    const pg = pageById(m[1]!);
    if (!pg) return res(404);
    const shape = (users: string[]) => ({ restrictions: { user: { results: users.map((accountId) => ({ accountId })) }, group: { results: [] } } });
    if (m[2]) return res(200, { read: shape(pg.read), update: shape(pg.update) });
    if (method === 'PUT') {
      const ops = b as Array<{ operation: 'read' | 'update'; restrictions: { user: Array<{ accountId: string }> } }>;
      const next: Record<'read' | 'update', string[]> = { read: [], update: [] };
      for (const o of ops) next[o.operation] = o.restrictions.user.map((u) => u.accountId);
      for (const op of ['read', 'update'] as const) {
        if (next[op].length > 0 && !next[op].includes(w.caller)) return res(400, { message: 'Provided ContentRestrictions evicts current user (you)' });
      }
      pg.read = next.read; pg.update = next.update;
      return res(200, {});
    }
  }
  if ((m = /^\/rest\/api\/content\/(\d+)\/label$/.exec(path))) {
    const pg = pageById(m[1]!);
    if (pg) for (const l of b as Array<{ name: string }>) pg.labels.push(l.name);
    return res(200, {});
  }
  if ((m = /^\/rest\/api\/content\/(\d+)\/permission\/check$/.exec(path))) {
    const sp = w.spaces.find((x) => x.homepageId === m![1]);
    const who = (b as { subject: { identifier: string } }).subject.identifier;
    return res(200, { hasPermission: !!sp && sp.viewers.includes(who) });
  }
  if (path === '/api/v2/spaces') {
    const keys = q.get('keys');
    const list = keys ? w.spaces.filter((x) => x.key === keys) : w.spaces;
    return res(200, { results: list.map((x) => ({ id: x.id, key: x.key, name: x.name, type: x.type, spaceOwnerId: x.ownerId ?? null, homepageId: x.homepageId })) });
  }
  if ((m = /^\/api\/v2\/spaces\/(\d+)$/.exec(path))) {
    const x = w.spaces.find((y) => y.id === m![1]);
    return x ? res(200, { id: x.id, key: x.key, name: x.name, type: x.type, spaceOwnerId: x.ownerId ?? null, homepageId: x.homepageId }) : res(404);
  }
  if ((m = /^\/api\/v2\/spaces\/(\d+)\/permissions$/.exec(path))) {
    const x = w.spaces.find((y) => y.id === m![1]);
    if (!x) return res(404);
    return res(200, { results: [
      { principal: { type: 'access-class', id: 'ALL_PRODUCT_ADMINS' }, operation: { key: 'administer', targetType: 'space' } },
      ...x.admins.map((id) => ({ principal: { type: 'user', id }, operation: { key: 'administer', targetType: 'space' } })),
      ...x.adminGroups.map((id) => ({ principal: { type: 'group', id }, operation: { key: 'administer', targetType: 'space' } })),
      ...x.viewers.map((id) => ({ principal: { type: 'user', id }, operation: { key: 'read', targetType: 'space' } })),
    ], _links: {} });
  }
  if (path === '/api/v2/tasks') {
    const who = q.get('assigned-to');
    return res(200, { results: w.tasks.filter((t) => (!who || t.assignee === who) && t.status === (q.get('status') ?? t.status)).map((t) => ({ id: t.id, pageId: t.pageId, body: { storage: { value: `<p>${t.text}</p>` } } })) });
  }
  return res(404, { message: `fake: no route ${method} ${path}` });
}

/** Adds the Confluence part of the demo layout (plan §18.2 items 9–15) to a fake site. */
export function withConfluence(s: FakeSite, caller = 'acc-admin'): FakeSite {
  const L = 'acc-leaver';
  const page = (id: string, title: string, extra: Partial<FakePage> = {}): FakePage => ({ id, title, spaceId: '1', ownerId: L, authorId: L, body: '<p>x</p>', version: 1, labels: [], editors: [L], read: [], update: [], history: [L], ...extra });
  s.confluence = true;
  s.wiki = {
    caller,
    spaces: [
      { id: '1', key: 'LEDEMO', name: 'Loose Ends Demo', type: 'global', homepageId: '100', admins: [L], adminGroups: [], viewers: [L, 'acc-maya', 'acc-admin'] },
      { id: '2', key: 'TEAM', name: 'Team', type: 'global', homepageId: '200', admins: [L, 'acc-priya'], adminGroups: [], viewers: [L, 'acc-maya', 'acc-priya', 'acc-admin'] },
    ],
    pages: [
      page('101', 'Payments incident runbook', { labels: ['runbook'] }),
      page('102', 'On-call rota', { update: [L] }),
      page('103', 'Vendor contracts', { read: [L], update: [L] }),
      page('104', 'Release checklist'),
      page('105', 'Release checklist: web', { parentId: '104' }),
      page('106', 'Release checklist: mobile', { parentId: '104' }),
      page('107', 'Team handbook', { history: [L, 'acc-maya'], editors: [L, 'acc-maya'], labels: ['runbook'] }), // co-authored
      page('201', 'Maya page mentioning Lee', { ownerId: 'acc-maya', authorId: 'acc-maya', editors: ['acc-maya'], history: ['acc-maya'], body: `<p><ac:link><ri:user ri:account-id="${L}" /></ac:link></p>`, spaceId: '2' }),
    ],
    tasks: [{ id: '5001', pageId: '104', assignee: L, status: 'incomplete', text: 'Update this checklist' }],
  };
  return s;
}

/** A fake Teamwork Graph answering the three persisted queries. */
export function fakeGraph(rows: { pages?: Array<[string, string?]>; teams?: Array<[string, string]> } = {}, fail?: string) {
  return async (_query: string, variables: Record<string, unknown>) => {
    if (fail) return { status: 200, body: { errors: [{ message: fail }] } };
    const k = String(variables.k);
    const pageAri = (id: string) => `ari:cloud:confluence:cloud:page/${id}`;
    const userAri = (id: string) => `ari:cloud:identity::user/${id}`;
    const edge = (cols: Record<string, string>) => ({ node: { columns: Object.entries(cols).map(([key, id]) => ({ key, value: { __typename: 'CypherQueryResultNode', id } })) } });
    let edges: unknown[] = [];
    if (k === '8e0779d0-8e3f-46bf-a6f9-292c95749990') edges = [...new Set((rows.pages ?? []).map(([p]) => p))].map((p) => edge({ p: pageAri(p) }));
    if (k === '26bcfa85-510b-4231-8207-874160f5e0cc') edges = (rows.pages ?? []).filter(([, c]) => c).map(([p, c]) => edge({ p: pageAri(p), c: userAri(c!) }));
    if (k === '131aac59-2690-4e90-89bc-10510e277c9c') edges = (rows.teams ?? []).map(([t, m]) => edge({ t, m: userAri(m) }));
    return { status: 200, body: { data: { customQuery: { edges, pageInfo: { hasNextPage: false } } } } };
  };
}
