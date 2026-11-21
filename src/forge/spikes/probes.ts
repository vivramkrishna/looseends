// Phase 0 spike probes (plan §22). Throwaway: each probe is one REST or graph call whose raw answer
// settles a ⚠ VERIFY item. Results go to the console page, `forge logs`, and then (sanitized) to
// test/fixtures/api/ and docs/VERIFY-LOG.md. Delete this folder when Phase 0 is done.

export type Principal = 'user' | 'app';
export type Product = 'jira' | 'confluence' | 'twg';

export interface Probe {
  id: string;
  spike: string;
  title: string;
  product: Product;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Path template. `{name}` is replaced by the URL-encoded param; `{who}` defaults to the caller. */
  path?: string;
  /** JSON body template (strings may contain `{name}`), or a GraphQL query for product 'twg'. */
  body?: unknown;
  query?: string;
  principals: Principal[];
  params?: string[];
  write?: boolean;
}

const BOTH: Principal[] = ['user', 'app'];
const USER: Principal[] = ['user'];

export const READ_PROBES: Probe[] = [
  { id: 'myself', spike: 'S0', title: 'Who am I', product: 'jira', path: '/rest/api/3/myself', principals: BOTH },
  { id: 'admin', spike: 'S0', title: 'Caller has ADMINISTER', product: 'jira', path: '/rest/api/3/mypermissions?permissions=ADMINISTER', principals: BOTH },
  { id: 'user', spike: 'S0', title: 'User by account id', product: 'jira', path: '/rest/api/3/user?accountId={who}', principals: BOTH, params: ['who'] },
  { id: 'users-bulk', spike: 'S0', title: 'Users bulk (max per call?)', product: 'jira', path: '/rest/api/3/user/bulk?accountId={who}&maxResults=50', principals: USER, params: ['who'] },

  { id: 'filters-override', spike: 'S3', title: 'Filters by owner, overrideSharePermissions', product: 'jira', path: '/rest/api/3/filter/search?accountId={who}&overrideSharePermissions=true&expand=owner,jql,sharePermissions,subscriptions&maxResults=50', principals: BOTH, params: ['who'] },
  { id: 'filters-plain', spike: 'S3', title: 'Filters by owner, no override', product: 'jira', path: '/rest/api/3/filter/search?accountId={who}&expand=owner,sharePermissions&maxResults=50', principals: BOTH, params: ['who'] },
  { id: 'filters-all', spike: 'J13', title: 'All filters with JQL (J13 loop)', product: 'jira', path: '/rest/api/3/filter/search?overrideSharePermissions=true&expand=jql,owner&maxResults=100', principals: USER },

  { id: 'dashboards-owner', spike: 'S4', title: 'Dashboards by owner (accountId supported?)', product: 'jira', path: '/rest/api/3/dashboard/search?accountId={who}&expand=owner,sharePermissions&maxResults=50', principals: BOTH, params: ['who'] },
  { id: 'gadgets', spike: 'S4', title: 'Gadgets of a dashboard', product: 'jira', path: '/rest/api/3/dashboard/{dashboardId}/gadget', principals: USER, params: ['dashboardId'] },
  { id: 'gadget-props', spike: 'S4', title: 'Gadget item properties (filter id?)', product: 'jira', path: '/rest/api/3/dashboard/{dashboardId}/items/{itemId}/properties', principals: USER, params: ['dashboardId', 'itemId'] },

  { id: 'boards', spike: 'J5', title: 'Boards', product: 'jira', path: '/rest/agile/1.0/board?maxResults=50', principals: BOTH },
  { id: 'board-config', spike: 'J5', title: 'Board configuration (filter id)', product: 'jira', path: '/rest/agile/1.0/board/{boardId}/configuration', principals: USER, params: ['boardId'] },

  { id: 'projects', spike: 'S9', title: 'Projects with lead', product: 'jira', path: '/rest/api/3/project/search?expand=lead&maxResults=50', principals: BOTH },
  { id: 'project', spike: 'S9', title: 'Project (assigneeType field?)', product: 'jira', path: '/rest/api/3/project/{projectKey}?expand=lead', principals: USER, params: ['projectKey'] },
  { id: 'components', spike: 'S9', title: 'Project components', product: 'jira', path: '/rest/api/3/project/{projectKey}/components', principals: USER, params: ['projectKey'] },
  { id: 'component-search', spike: 'S9', title: 'Component search across projects (exists?)', product: 'jira', path: '/rest/api/3/component?projectIdsOrKeys={projectKey}&maxResults=50', principals: USER, params: ['projectKey'] },
  { id: 'roles', spike: 'S9', title: 'Project roles', product: 'jira', path: '/rest/api/3/project/{projectKey}/role', principals: USER, params: ['projectKey'] },
  { id: 'role', spike: 'S9', title: 'Role actors', product: 'jira', path: '/rest/api/3/project/{projectKey}/role/{roleId}', principals: USER, params: ['projectKey', 'roleId'] },
  { id: 'assignable', spike: 'S9', title: 'Assignable user check', product: 'jira', path: '/rest/api/3/user/assignable/search?project={projectKey}&accountId={who}', principals: USER, params: ['projectKey', 'who'] },
  { id: 'perm-schemes', spike: 'J12', title: 'Permission schemes (holder.value vs parameter)', product: 'jira', path: '/rest/api/3/permissionscheme?expand=permissions', principals: USER },
  { id: 'fields', spike: 'J10', title: 'Fields (user picker schema)', product: 'jira', path: '/rest/api/3/field', principals: USER },

  { id: 'jql-open', spike: 'J9', title: 'Open work (search/jql)', product: 'jira', method: 'POST', path: '/rest/api/3/search/jql', body: { jql: 'assignee = "{who}" AND statusCategory != Done ORDER BY priority DESC, duedate ASC', fields: ['summary', 'status', 'priority', 'duedate', 'project', 'components', 'labels'], maxResults: 5 }, principals: BOTH, params: ['who'] },
  { id: 'jql-was-during', spike: 'J9', title: 'Activity count with WAS … DURING', product: 'jira', method: 'POST', path: '/rest/api/3/search/approximate-count', body: { jql: 'assignee was "{who}" DURING (-90d, now())' }, principals: USER, params: ['who'] },
  { id: 'jql-approvals', spike: 'S10', title: 'JSM approvals JQL', product: 'jira', method: 'POST', path: '/rest/api/3/search/jql', body: { jql: 'approver = "{who}" AND approval = pending()', fields: ['summary'], maxResults: 5 }, principals: USER, params: ['who'] },
  { id: 'servicedesks', spike: 'S10', title: 'JSM service desks', product: 'jira', path: '/rest/servicedeskapi/servicedesk', principals: BOTH },
  { id: 'assets-workspace', spike: 'S10', title: 'Assets workspace id', product: 'jira', path: '/rest/servicedeskapi/assets/workspace', principals: BOTH },

  { id: 'cql-creator', spike: 'S5', title: 'CQL pages created/contributed', product: 'confluence', path: '/wiki/rest/api/search?cql=(creator%3D%22{who}%22%20OR%20contributor%3D%22{who}%22)%20AND%20type%20in%20(page%2Cblogpost)&limit=25', principals: BOTH, params: ['who'] },
  { id: 'page', spike: 'S5', title: 'Page v2 (ownerId field?)', product: 'confluence', path: '/wiki/api/v2/pages/{pageId}', principals: BOTH, params: ['pageId'] },
  { id: 'page-versions', spike: 'S5', title: 'Page versions (authors)', product: 'confluence', path: '/wiki/api/v2/pages/{pageId}/versions?limit=50', principals: USER, params: ['pageId'] },
  { id: 'restrictions', spike: 'S5', title: 'Page restrictions byOperation', product: 'confluence', path: '/wiki/rest/api/content/{pageId}/restriction/byOperation', principals: BOTH, params: ['pageId'] },
  { id: 'ancestors', spike: 'S5', title: 'Page ancestors', product: 'confluence', path: '/wiki/rest/api/content/{pageId}?expand=ancestors', principals: USER, params: ['pageId'] },
  { id: 'spaces', spike: 'S6', title: 'Spaces v2', product: 'confluence', path: '/wiki/api/v2/spaces?limit=10', principals: BOTH },
  { id: 'space-perms', spike: 'S6', title: 'Space permissions v2', product: 'confluence', path: '/wiki/api/v2/spaces/{spaceId}/permissions?limit=50', principals: BOTH, params: ['spaceId'] },
  { id: 'personal-spaces', spike: 'C5', title: 'Personal spaces', product: 'confluence', path: '/wiki/api/v2/spaces?type=personal&limit=25', principals: USER },
  { id: 'tasks', spike: 'C7', title: 'Tasks assigned (param names?)', product: 'confluence', path: '/wiki/api/v2/tasks?assigned-to={who}&status=incomplete&limit=25', principals: USER, params: ['who'] },
  { id: 'cql-mention', spike: 'C8', title: 'CQL mentions', product: 'confluence', path: '/wiki/rest/api/search?cql=mention%3D%22{who}%22%20AND%20type%3Dpage&limit=25', principals: USER, params: ['who'] },

  { id: 'twg-fields', spike: 'S1', title: 'TWG schema: Query field names', product: 'twg', query: 'query looseends_spike_fields { __type(name: "Query") { fields { name args { name } } } }', principals: USER },
  { id: 'twg-assigned', spike: 'S1', title: 'TWG atlassianUserAssignedJiraWorkItems', product: 'twg', query: 'query looseends_spike_assigned($u: ID!) { atlassianUserAssignedJiraWorkItems(userId: $u, first: 5) { edges { node { __typename } } pageInfo { hasNextPage endCursor } } }', principals: USER, params: ['who'] },
  { id: 'twg-content', spike: 'S1', title: 'TWG atlassianUserContent CREATED', product: 'twg', query: 'query looseends_spike_content($u: ID!) { atlassianUserContent(userId: $u, roles: [CREATED], since: "P365D", first: 5) { edges { node { __typename } } pageInfo { hasNextPage } } }', principals: USER, params: ['who'] },
  { id: 'twg-teams', spike: 'S1', title: 'TWG atlassianUserInTeams', product: 'twg', query: 'query looseends_spike_teams($u: ID!) { atlassianUserInTeams(userId: $u, first: 5) { edges { node { __typename } } pageInfo { hasNextPage } } }', principals: USER, params: ['who'] },
  { id: 'twg-goals', spike: 'S1', title: 'TWG atlassianUserGoalsAndProjects', product: 'twg', query: 'query looseends_spike_goals($u: ID!) { atlassianUserGoalsAndProjects(userId: $u, roles: [OWNS, CONTRIBUTES], first: 5) { edges { node { __typename } } pageInfo { hasNextPage } } }', principals: USER, params: ['who'] },
  { id: 'twg-page-contrib', spike: 'S1', title: 'TWG confluencePageContributors (page ARI)', product: 'twg', query: 'query looseends_spike_contrib($p: ID!) { confluencePageContributors(id: $p, first: 5) { edges { node { __typename } } } }', principals: USER, params: ['pageAri'] },
  { id: 'twg-type', spike: 'S2', title: 'TWG schema: describe a type', product: 'twg', query: 'query looseends_spike_type($t: String!) { __type(name: $t) { kind name inputFields { name type { name kind ofType { name kind ofType { name } } } } fields { name args { name type { name kind ofType { name } } } type { name kind ofType { name kind ofType { name } } } } possibleTypes { name } } }', principals: USER, params: ['typeName'] },
  { id: 'twg-custom', spike: 'S2', title: 'TWG customQuery (persisted key)', product: 'twg', query: 'query looseends_spike_custom($k: String!, $p: CypherRequestParams) { customQuery(queryKey: $k, queryParams: $p, first: 5) { edges { node { columns { key value { __typename ... on CypherQueryResultNode { id } } } } } pageInfo { hasNextPage } } }', principals: USER, params: ['queryKey', 'who'] },
];

export const WRITE_PROBES: Probe[] = [
  { id: 'w-filter-owner', spike: 'S3', title: 'Change filter owner', product: 'jira', method: 'PUT', path: '/rest/api/3/filter/{filterId}/owner', body: { accountId: '{to}' }, principals: BOTH, params: ['filterId', 'to'], write: true },
  { id: 'w-dash-owner', spike: 'S4', title: 'Dashboard bulk changeOwner, extendAdminPermissions', product: 'jira', method: 'PUT', path: '/rest/api/3/dashboard/bulk/edit', body: { action: 'changeOwner', entityIds: ['{dashboardId}'], changeOwnerDetails: { newOwner: '{to}' }, extendAdminPermissions: true }, principals: BOTH, params: ['dashboardId', 'to'], write: true },
  { id: 'w-dash-owner-plain', spike: 'S4', title: 'Dashboard bulk changeOwner, no extend flag', product: 'jira', method: 'PUT', path: '/rest/api/3/dashboard/bulk/edit', body: { action: 'changeOwner', entityIds: ['{dashboardId}'], changeOwnerDetails: { newOwner: '{to}' } }, principals: BOTH, params: ['dashboardId', 'to'], write: true },
  { id: 'w-project-lead', spike: 'S9', title: 'Project lead', product: 'jira', method: 'PUT', path: '/rest/api/3/project/{projectKey}', body: { leadAccountId: '{to}' }, principals: BOTH, params: ['projectKey', 'to'], write: true },
  { id: 'w-component-lead', spike: 'S9', title: 'Component lead', product: 'jira', method: 'PUT', path: '/rest/api/3/component/{componentId}', body: { leadAccountId: '{to}' }, principals: BOTH, params: ['componentId', 'to'], write: true },
  { id: 'w-role-add', spike: 'S9', title: 'Add user to project role', product: 'jira', method: 'POST', path: '/rest/api/3/project/{projectKey}/role/{roleId}', body: { user: ['{to}'] }, principals: BOTH, params: ['projectKey', 'roleId', 'to'], write: true },
  { id: 'w-role-remove', spike: 'S9', title: 'Remove user from project role', product: 'jira', method: 'DELETE', path: '/rest/api/3/project/{projectKey}/role/{roleId}?user={to}', principals: BOTH, params: ['projectKey', 'roleId', 'to'], write: true },
  { id: 'w-issue-prop', spike: 'S11', title: 'Set looseends.verdict issue property', product: 'jira', method: 'PUT', path: '/rest/api/3/issue/{issueKey}/properties/looseends.verdict', body: { verdict: '{verdict}' }, principals: BOTH, params: ['issueKey', 'verdict'], write: true },
  { id: 'w-page-owner', spike: 'S5', title: 'Change page owner (GET body, PUT ownerId, version+1)', product: 'confluence', principals: BOTH, params: ['pageId', 'to'], write: true },
  { id: 'w-restrict-update', spike: 'S5', title: 'Add user to page edit restriction', product: 'confluence', method: 'PUT', path: '/wiki/rest/api/content/{pageId}/restriction/byOperation/update/user?accountId={to}', principals: BOTH, params: ['pageId', 'to'], write: true },
  { id: 'w-restrict-read', spike: 'S5', title: 'Add user to page view restriction', product: 'confluence', method: 'PUT', path: '/wiki/rest/api/content/{pageId}/restriction/byOperation/read/user?accountId={to}', principals: BOTH, params: ['pageId', 'to'], write: true },
  { id: 'w-restrict-set-two', spike: 'S5', title: 'Set page restriction {op} to exactly [to, to2]', product: 'confluence', method: 'PUT', path: '/wiki/rest/api/content/{pageId}/restriction', body: [{ operation: '{op}', restrictions: { user: [{ type: 'known', accountId: '{to}' }, { type: 'known', accountId: '{to2}' }], group: [] } }], principals: BOTH, params: ['pageId', 'op', 'to', 'to2'], write: true },
  { id: 'w-restrict-remove', spike: 'S5', title: 'Remove user from page restriction {op}', product: 'confluence', method: 'DELETE', path: '/wiki/rest/api/content/{pageId}/restriction/byOperation/{op}/user?accountId={to}', principals: BOTH, params: ['pageId', 'op', 'to'], write: true },
  { id: 'w-space-admin', spike: 'S6', title: 'Add space admin (v1)', product: 'confluence', method: 'POST', path: '/wiki/rest/api/space/{spaceKey}/permission', body: { subject: { type: 'user', identifier: '{to}' }, operation: { key: 'administer', target: 'space' } }, principals: BOTH, params: ['spaceKey', 'to'], write: true },
];

export const ALL_PROBES = [...READ_PROBES, ...WRITE_PROBES];

export function probeById(id: string): Probe | undefined {
  return ALL_PROBES.find((p) => p.id === id);
}

/** Missing required params (other than `who`, which defaults to the caller). */
export function missingParams(p: Probe, params: Record<string, string>): string[] {
  return (p.params ?? []).filter((k) => k !== 'who' && !params[k]?.trim());
}

export function fillPath(template: string, params: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(params[k] ?? ''));
}

export function fillBody(template: unknown, params: Record<string, string>): unknown {
  if (typeof template === 'string') return template.replace(/\{(\w+)\}/g, (_, k: string) => params[k] ?? '');
  if (Array.isArray(template)) return template.map((t) => fillBody(t, params));
  if (template && typeof template === 'object') {
    return Object.fromEntries(Object.entries(template).map(([k, v]) => [k, fillBody(v, params)]));
  }
  return template;
}

const REDACT = new Set(['emailAddress', 'email', 'avatarUrls', 'avatarUrl', 'profilePicture', 'publicName', 'timeZone', 'locale']);

/** Drop personal fields before anything is shown, logged or saved as a fixture (PRIVACY.md). */
export function redact(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(redact);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).filter(([k]) => !REDACT.has(k)).map(([k, x]) => [k, redact(x)]));
  }
  return v;
}

export function truncate(text: string, max = 12_000): string {
  return text.length <= max ? text : `${text.slice(0, max)}… [${text.length - max} more chars]`;
}
