// A small stateful fake of the Jira REST endpoints Loose Ends uses, for collector, adapter and
// service tests. Response shapes follow the sanitized fixtures in test/fixtures/api.
import type { RawResponse, Transport } from '../../src/forge/http';

export interface FakeUser { accountId: string; displayName: string; active: boolean; accountType: string }
export interface FakeFilter { id: string; name: string; owner: string; jql: string; shares: unknown[] }
export interface FakeDashboard { id: string; name: string; owner: string; shares: unknown[] }
export interface FakeProject { key: string; name: string; lead: string; assigneeType: string; roles: Record<string, { name: string; users: string[]; groups: string[] }> }
export interface FakeComponent { id: string; name: string; project: string; lead?: string; assigneeType: string }
export interface FakeIssue { key: string; summary: string; project: string; assignee?: string; status: 'new' | 'indeterminate' | 'done'; priority: string; components: string[]; comments: string[] }
export interface FakeBoard { id: number; name: string; filterId: string; projectKey: string }

export interface FakeSite {
  users: FakeUser[];
  filters: FakeFilter[];
  dashboards: FakeDashboard[];
  projects: FakeProject[];
  components: FakeComponent[];
  issues: FakeIssue[];
  boards: FakeBoard[];
  properties: Record<string, unknown>;
  confluence: boolean;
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

    if (product === 'confluence') return s.confluence ? res(200, { results: [] }) : res(404);
    const p = seg.slice(3).join('/'); // after rest/api/3 (or rest/agile/1.0)

    if (seg[1] === 'agile') {
      if (p === 'board') return res(200, page(s.boards.map((x) => ({ id: x.id, name: x.name, location: { projectKey: x.projectKey } })), num('startAt', 0), num('maxResults', 50)));
      const m = /^board\/(\d+)\/configuration$/.exec(p);
      if (m) { const bd = s.boards.find((x) => x.id === Number(m[1])); return bd ? res(200, { filter: { id: bd.filterId } }) : res(404); }
      return res(404);
    }
    if (p === 'user' && method === 'GET') { const u = user(s, q.get('accountId') ?? ''); return u ? res(200, userBody(u)) : res(404); }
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
      return res(200, page(visible.map((f) => ({ id: f.id, name: f.name, owner: userBody(user(s, f.owner)), jql: f.jql, sharePermissions: f.shares, viewUrl: `https://fake/issues/?filter=${f.id}` })), num('startAt', 0), num('maxResults', 50)));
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
      const open = s.issues.filter((i) => i.assignee === who && i.status !== 'done');
      const start = Number(b!.nextPageToken ?? 0);
      const max = Number(b!.maxResults ?? 50);
      const slice = open.slice(start, start + max);
      const more = start + slice.length < open.length;
      return res(200, {
        issues: slice.map((i) => ({ key: i.key, fields: {
          summary: i.summary, status: { statusCategory: { key: i.status } }, priority: { name: i.priority }, duedate: null,
          project: { key: i.project }, components: i.components.map((id) => ({ id })), labels: [], watches: { watchCount: 1 },
          comment: { comments: i.comments.map((a) => ({ author: { accountId: a } })) },
        } })),
        ...(more ? { nextPageToken: String(start + slice.length) } : {}),
        isLast: !more,
      });
    }
    if (p === 'search/approximate-count') {
      const jql = String(b!.jql);
      const who = /assignee = "([^"]+)"/.exec(jql)?.[1];
      const proj = /project = "([^"]+)"/.exec(jql)?.[1];
      const comp = /component = (\d+)/.exec(jql)?.[1];
      return res(200, { count: s.issues.filter((i) => i.assignee === who && (!proj || i.project === proj) && (!comp || i.components.includes(comp)) && (proj || comp ? true : i.status !== 'done')).length });
    }
    m = /^issue\/([A-Z0-9]+-\d+)(\/assignee|\/properties\/(.+))?$/.exec(p);
    if (m) {
      const i = s.issues.find((x) => x.key === m![1]);
      if (!i) return res(404);
      if (m[3]) { s.properties[`${i.key}/${m[3]}`] = b; return res(200, {}); }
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
