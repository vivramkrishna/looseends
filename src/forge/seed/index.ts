// "Load demo data" (Jira items 1–8, 16, 18; Confluence items 9–15). Everything is created as the admin running it
// (asUser), who becomes the demo leaver. Each created id is recorded with the finding it should produce,
// and removal only touches recorded ids (never a name search).
import { DEMO_LABEL, DEMO_PROJECT_KEY, DEMO_SPACE_KEY } from '../../shared/brand';
import type { BreakMode, SurfaceId } from '../../shared/types';
import { type Http, HttpError, p } from '../http';
import type { Repo } from '../store/repo';

export interface SeedObject { kind: 'project' | 'component' | 'issue' | 'filter' | 'board' | 'dashboard' | 'space' | 'page'; id: string; title: string }
export interface Expected { surface: SurfaceId; id: string; mode?: BreakMode; title: string; /** boards: the filter whose owner change fixes them */ via?: string }
export interface SeedState {
  step: number;
  issuesMade: number;
  me: string;
  projectId?: string;
  ticketKey?: string;
  components: Record<string, string>;
  filters: Record<string, string>;
  created: SeedObject[];
  expected: Expected[];
  log: string[];
  done: boolean;
  /** 1 = Jira only (Phase 2), 2 = + Confluence, 3 = + dashboard gadget (J4). A done v1 seed resumes at the Confluence steps. */
  version?: number;
  spaceId?: string;
  pages?: Record<string, string>;
  /** Keys actually used: a removed demo stays in the trash for 60 days and keeps its key, so a reload takes the next one. */
  projectKey?: string;
  spaceKey?: string;
  /** A work item already made and recorded whose comment didn't post yet: posted first on the next pass. */
  pendingComment?: { key: string; text: string };
}

export const SEED_VERSION = 3;
const CONFLUENCE_STEP = 8;

export const SEED_KEY = 'seed:state';
const PROJECT_NAME = 'Loose Ends Demo Ops';

const ISSUES: Array<{ summary: string; priority?: string; dueInDays?: number; component?: string; comment?: string }> = [
  { summary: 'Payment retries fail for EUR cards', priority: 'Highest', component: 'Payments', comment: 'Root cause is in the retry window; only I have the vendor contact.' },
  { summary: 'Rotate the payment gateway API key', priority: 'Highest', dueInDays: 3, component: 'Payments' },
  { summary: 'Quarterly access review for LEOPS', dueInDays: 5 },
  { summary: 'Onboarding checklist for new support hires', component: 'Onboarding', comment: 'Draft is in my personal space.' },
  { summary: 'Fix flaky invoice export' },
  { summary: 'Write the payments incident runbook', component: 'Payments' },
  { summary: 'Clean up old webhook endpoints' },
  { summary: 'Hand over the vendor escalation contacts', comment: 'Only I know the escalation path.' },
];

type Sleep = (ms: number) => Promise<void>;
const pause: Sleep = (ms) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Jira's answers while a brand-new project or work item settles: the creator's new role hasn't applied yet, or a
 * just-created item isn't visible yet (looseends-clean, Jira-only listed app, 17 Dec 2026). Both cleared within
 * seconds; the same calls answered 200 from the admin's browser right after.
 */
const settling = (e: unknown) => e instanceof HttpError && (
  (e.status === 400 && /browse project permission/i.test(e.excerpt))
  || (e.status === 404 && /does not exist or you do not have permission/i.test(e.excerpt)));

async function whenSettled<T>(sleep: Sleep, call: () => Promise<T>): Promise<T> {
  for (const wait of [2000, 4000]) {
    try { return await call(); } catch (e) { if (!settling(e)) throw e; }
    await sleep(wait);
  }
  return call();
}

/**
 * Create a demo work item. On a brand-new site a new project's permissions settle for a few seconds, and
 * Jira answers 400/403 meanwhile ("not on the appropriate screen", "no permission"): retry twice, then create
 * without the optional fields and assign in a second call (F-010).
 */
async function createIssue(http: Http, fields: Record<string, unknown>, extras: Record<string, unknown>, log: string[], label: string, sleep: Sleep): Promise<{ key: string }> {
  let last: unknown;
  for (const wait of [0, 3000, 6000]) {
    if (wait) await sleep(wait);
    try { return await http.json('jira', 'POST', '/rest/api/3/issue', { fields: { ...fields, ...extras } }); } catch (e) {
      if (!(e instanceof HttpError && (e.status === 400 || e.status === 403))) throw e;
      last = e;
    }
  }
  const { assignee, ...bare } = fields;
  const issue = await http.json<{ key: string }>('jira', 'POST', '/rest/api/3/issue', { fields: bare });
  if (assignee) await http.json('jira', 'PUT', `${p`/rest/api/3/issue/${issue.key}`}?notifyUsers=false`, { fields: { assignee } });
  log.push(`Note: ${label} created without priority/due date (${last instanceof HttpError ? last.excerpt : 'refused'})`);
  return issue;
}

const adf = (text: string) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const plusDays = (now: number, d: number) => new Date(now + d * 86_400_000).toISOString().slice(0, 10);

const MAX_KEY_TRIES = 9;
const nth = (base: string, n: number) => (n === 1 ? base : `${base}${n}`);
const taken = (e: unknown) => e instanceof HttpError && e.status === 400 && /already exists|in use|uses this project key|already in use/i.test(e.excerpt);

const FILTER_RESULTS_GADGET = 'rest/gadgets/1.0/g/com.atlassian.jira.gadgets:filter-results-gadget/gadgets/filter-results-gadget.xml';

/** A "Filter results" gadget on the private filter; Jira keeps its filter in the item property `config` (VERIFY-LOG J4). */
async function addDemoGadget(http: Http, st: SeedState) {
  const dash = st.created.find((o) => o.kind === 'dashboard');
  const filterId = st.filters['My triage (private)'];
  if (!dash || !filterId) return;
  const g = await http.json<{ id: number }>('jira', 'POST', p`/rest/api/3/dashboard/${dash.id}/gadget`, { uri: FILTER_RESULTS_GADGET, title: 'My triage' });
  await http.json('jira', 'PUT', p`/rest/api/3/dashboard/${dash.id}/items/${g.id}/properties/config`, {
    filterId: `filter-${filterId}`, isConfigured: 'true', num: '10', columnNames: '--Default--', isPopup: 'false', refresh: 'false',
  });
  const row = st.expected.find((e) => e.surface === 'J1' && e.id === filterId);
  if (row) row.mode = 'DARK';
  st.log.push(`Added a "Filter results" gadget on the private filter to "${dash.title}"`);
}

export async function seedStep(http: Http, repo: Repo, me: string, now: () => number = Date.now, sleep: Sleep = pause): Promise<SeedState> {
  const st: SeedState = (await repo.getKv<SeedState>(SEED_KEY)) ?? {
    step: 0, issuesMade: 0, me, components: {}, filters: {}, created: [], expected: [], log: [], done: false,
  };
  if (st.done && (st.version ?? 1) >= SEED_VERSION) return st;
  if (st.me !== me) throw new Error('Demo data was loaded by another admin. Remove it first (as them), or ask them to.');
  if (st.done && st.version === 2) { // only the gadget is new
    try {
      await addDemoGadget(http, st);
    } catch (e) {
      if (!(e instanceof HttpError && (e.missing || e.denied))) throw e;
      st.log.push('Could not add the gadget: the demo dashboard has moved to someone else. Remove and reload the demo data to get it.');
    }
    st.version = SEED_VERSION;
    await repo.setKv(SEED_KEY, st);
    return st;
  }
  if (st.done) { st.done = false; st.step = CONFLUENCE_STEP; st.log.push('Adding the Confluence demo data.'); }
  const made = (o: SeedObject, ...exp: Array<Omit<Expected, 'title'>>) => {
    st.created.push(o);
    for (const e of exp) st.expected.push({ ...e, title: o.title });
    st.log.push(`Created ${o.kind} "${o.title}"`);
  };
  const pk = () => st.projectKey ?? DEMO_PROJECT_KEY;
  const save = async () => { await repo.setKv(SEED_KEY, st); return st; };
  // Jira filter and dashboard names are unique per owner, so another demo on the same site (or one not fully
  // removed) blocks the plain name (looseends-clean production, 17 Dec 2026): retry as "<name> (<key>)", then numbered.
  const withFreeName = async <T>(base: string, create: (name: string) => Promise<T>): Promise<{ made: T; name: string }> => {
    for (let n = 1; ; n++) {
      const name = n === 1 ? base : `${base} (${pk()}${n === 2 ? '' : ` ${n - 1}`})`;
      try {
        return { made: await create(name), name };
      } catch (e) {
        if (!(taken(e) && n < MAX_KEY_TRIES)) throw e;
      }
    }
  };
  const start = now();

  while (!st.done && now() - start < 10_000) {
    switch (st.step) {
      case 0: { // 1. project, lead = me, default assignee = lead (J7 MISROUTES); creator lands in Administrators (J11)
        for (let n = 1; !st.projectId; n++) {
          const key = nth(DEMO_PROJECT_KEY, n);
          try {
            const pr = await http.json<{ id: number | string; key: string }>('jira', 'POST', '/rest/api/3/project', {
              key, name: nth(PROJECT_NAME, n), projectTypeKey: 'software',
              projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic', leadAccountId: me, assigneeType: 'PROJECT_LEAD',
            });
            st.projectId = String(pr.id);
            st.projectKey = key;
          } catch (e) {
            if (taken(e) && n < MAX_KEY_TRIES) continue; // e.g. a removed demo still in the trash
            if (e instanceof HttpError && e.status === 400) throw new Error(`Could not create project ${key}: ${e.excerpt}. If a project with that key exists, remove or rename it first.`);
            throw e;
          }
        }
        made({ kind: 'project', id: pk(), title: `${PROJECT_NAME} (${pk()})` }, { surface: 'J7', id: pk(), mode: 'MISROUTES' });
        // On a fresh site the new project's Administrators role can be empty, and after a few seconds the
        // creator loses Browse and Create (FAILURES F-010). Put the creator in the role.
        const roles = await http.json<Record<string, string>>('jira', 'GET', p`/rest/api/3/project/${pk()}/role`);
        const adminRole = Object.entries(roles).find(([name]) => name === 'Administrators')?.[1].split('/').pop();
        if (adminRole) await http.json('jira', 'POST', p`/rest/api/3/project/${pk()}/role/${adminRole}`, { user: [me] });
        st.step++;
        break;
      }
      case 1: { // the kanban template makes a board on its own filter, both owned by me
        const boards = await whenSettled(sleep, () => http.json<{ values?: Array<{ id: number; name: string }> }>('jira', 'GET', p`/rest/agile/1.0/board?projectKeyOrId=${pk()}`));
        for (const b of boards.values ?? []) {
          const cfg = await http.json<{ filter?: { id?: string | number; name?: string } }>('jira', 'GET', p`/rest/agile/1.0/board/${b.id}/configuration`);
          if (cfg.filter?.id !== undefined) made({ kind: 'filter', id: String(cfg.filter.id), title: cfg.filter.name ?? 'Board filter' }, { surface: 'J1', id: String(cfg.filter.id) });
          made({ kind: 'board', id: String(b.id), title: b.name }, { surface: 'J5', id: String(b.id), ...(cfg.filter?.id !== undefined ? { via: String(cfg.filter.id) } : {}) });
        }
        // Administrators role: the creator is its only user unless the site adds groups (J11 LOCKS when sole).
        st.step++;
        break;
      }
      case 2: { // 2. components
        for (const [name, assigneeType, mode] of [['Payments', 'COMPONENT_LEAD', 'MISROUTES'], ['Onboarding', 'PROJECT_DEFAULT', 'ORPHANS']] as const) {
          const c = await http.json<{ id: string }>('jira', 'POST', '/rest/api/3/component', { name, project: pk(), leadAccountId: me, assigneeType, description: DEMO_LABEL });
          st.components[name] = String(c.id);
          made({ kind: 'component', id: String(c.id), title: `${name} (${pk()})` }, { surface: 'J8', id: String(c.id), mode });
        }
        st.step++;
        break;
      }
      case 3: { // 3. eight work items assigned to me, up to three per pass
        const comment = async (key: string, text: string) => {
          await whenSettled(sleep, () => http.json('jira', 'POST', p`/rest/api/3/issue/${key}/comment`, { body: adf(text) }));
          delete st.pendingComment;
          await save();
        };
        if (st.pendingComment) await comment(st.pendingComment.key, st.pendingComment.text);
        for (const spec of ISSUES.slice(st.issuesMade, st.issuesMade + 3)) {
          if (now() - start >= 10_000) break; // retries can make an item slow: leave the rest for the next call
          const fields: Record<string, unknown> = {
            project: { key: pk() }, issuetype: { name: 'Task' }, summary: spec.summary,
            assignee: { accountId: me }, labels: [DEMO_LABEL],
          };
          if (spec.component) fields.components = [{ id: st.components[spec.component] }];
          const extras: Record<string, unknown> = {};
          if (spec.priority) extras.priority = { name: spec.priority };
          if (spec.dueInDays !== undefined) extras.duedate = plusDays(now(), spec.dueInDays);
          const issue = await createIssue(http, fields, extras, st.log, spec.summary, sleep);
          made({ kind: 'issue', id: issue.key, title: `${issue.key} ${spec.summary}` }, { surface: 'J9', id: issue.key });
          st.issuesMade++;
          if (spec.comment) st.pendingComment = { key: issue.key, text: spec.comment };
          await save(); // recorded before its comment: a failure from here on must not re-create it (F-010, F-011)
          if (spec.comment) await comment(issue.key, spec.comment);
        }
        if (st.issuesMade >= ISSUES.length) st.step++;
        break;
      }
      case 4: { // 4–6. filters
        // Some sites have no Components field, and Jira then refuses any JQL that names it (looseends-clean, 15 Dec 2026).
        const fields = await http.json<Array<{ id?: string }>>('jira', 'GET', '/rest/api/3/field');
        const hasComponents = fields.some((f) => f.id === 'components');
        if (!hasComponents) st.log.push('Note: this site has no Components field, so "LEOPS open payments" matches by summary instead.');
        const payments = hasComponents ? 'component = Payments' : 'summary ~ "payment*"';
        const specs = [
          { name: 'LEOPS open payments', jql: `project = ${pk()} AND ${payments} AND statusCategory != Done`, share: [{ type: 'project', project: { id: st.projectId } }] },
          { name: 'My triage (private)', jql: `project = ${pk()} AND assignee = currentUser() ORDER BY priority DESC`, share: [] },
          { name: 'Exec weekly', jql: `project = ${pk()} AND updated >= -7d`, share: [{ type: 'authenticated' }] },
        ];
        for (const f of specs) {
          if (st.filters[f.name]) continue; // made on an earlier try of this step; st.filters stays keyed by the plain name
          const { made: made1, name } = await withFreeName(f.name, (name) =>
            http.json<{ id: string }>('jira', 'POST', '/rest/api/3/filter', { name, jql: f.jql, description: DEMO_LABEL, sharePermissions: f.share }));
          st.filters[f.name] = String(made1.id);
          made({ kind: 'filter', id: String(made1.id), title: name }, { surface: 'J1', id: String(made1.id) });
          await save(); // a failure on the next filter must not re-create this one or drop it from Remove
        }
        st.step++;
        break;
      }
      case 5: { // 7. board on the shared filter
        const b = await http.json<{ id: number; name: string }>('jira', 'POST', '/rest/agile/1.0/board', {
          name: 'LEOPS Kanban', type: 'kanban', filterId: Number(st.filters['LEOPS open payments']), location: { type: 'project', projectKeyOrId: pk() },
        });
        made({ kind: 'board', id: String(b.id), title: b.name }, { surface: 'J5', id: String(b.id), via: st.filters['LEOPS open payments']! });
        st.step++;
        break;
      }
      case 6: { // 8. dashboard shared with logged-in users, with a gadget on the private filter (J4: makes #5 DARK)
        if (!st.created.some((o) => o.kind === 'dashboard')) { // a retry after a gadget failure must not make a second one
          const { made: d, name } = await withFreeName('Exec overview', (name) => http.json<{ id: string; name: string }>('jira', 'POST', '/rest/api/3/dashboard', {
            name, description: DEMO_LABEL, sharePermissions: [{ type: 'authenticated' }], editPermissions: [],
          }));
          made({ kind: 'dashboard', id: String(d.id), title: name }, { surface: 'J3', id: String(d.id) });
          await save();
        }
        await addDemoGadget(http, st);
        st.step++;
        break;
      }
      case 7: { // 18. offboarding ticket (not assigned to me, so it is not itself a finding)
        const me1 = await http.json<{ displayName?: string }>('jira', 'GET', p`/rest/api/3/user?accountId=${me}`);
        const t = await http.json<{ key: string }>('jira', 'POST', '/rest/api/3/issue', {
          fields: { project: { key: pk() }, issuetype: { name: 'Task' }, summary: `Offboard: ${me1.displayName ?? 'demo leaver'}`, labels: [DEMO_LABEL], assignee: null },
        });
        st.ticketKey = t.key;
        made({ kind: 'issue', id: t.key, title: `${t.key} Offboard ticket` });
        st.step++;
        break;
      }
      default:
        if (st.step >= CONFLUENCE_STEP) await confluenceStep(http, st, me, made);
        else st.step = CONFLUENCE_STEP;
    }
    if (st.done) { st.version = SEED_VERSION; st.log.push('Demo data ready.'); }
    await save();
  }
  return save();
}

/** Remove recorded demo objects in reverse order. Pages are not touched here (Confluence: later phase). */
const GOES_WITH_PROJECT = new Set<SeedObject['kind']>(['issue', 'component', 'board']);

export async function removeStep(http: Http, repo: Repo, now: () => number = Date.now): Promise<{ done: boolean; log: string[] }> {
  const st = await repo.getKv<SeedState>(SEED_KEY);
  if (!st) return { done: true, log: ['No demo data recorded.'] };
  const start = now();
  const log: string[] = [];
  while (st.created.length > 0 && now() - start < 10_000) {
    const o = st.created[st.created.length - 1]!;
    const path = {
      dashboard: p`/rest/api/3/dashboard/${o.id}`,
      board: p`/rest/agile/1.0/board/${o.id}`,
      filter: p`/rest/api/3/filter/${o.id}`,
      issue: p`/rest/api/3/issue/${o.id}`,
      component: p`/rest/api/3/component/${o.id}`,
      project: p`/rest/api/3/project/${o.id}`, // goes to the trash, restorable for 60 days
      page: p`/wiki/api/v2/pages/${o.id}`, // goes to the space trash
      space: p`/wiki/rest/api/space/${o.id}`,
    }[o.kind];
    try {
      await http.json(o.kind === 'page' || o.kind === 'space' ? 'confluence' : 'jira', 'DELETE', path);
      log.push(`Removed ${o.kind} "${o.title}"`);
    } catch (e) {
      if (!(e instanceof HttpError && (e.missing || e.denied))) throw e;
      if (e.missing) log.push(`Already gone: ${o.kind} "${o.title}"`);
      else if (GOES_WITH_PROJECT.has(o.kind) && st.created.some((x) => x.kind === 'project')) log.push(`Skipped ${o.kind} "${o.title}": it goes with the demo project`);
      else log.push(`Could not remove ${o.kind} "${o.title}" (it now belongs to someone else): delete it by hand`);
    }
    st.created.pop();
    await repo.setKv(SEED_KEY, st);
  }
  const done = st.created.length === 0;
  if (done) await repo.deleteKv(SEED_KEY);
  return { done, log };
}

const PAGES: Array<{ key: string; title: string; parent?: string; labels?: string[]; restrict?: 'update' | 'read'; body: (me: string) => string; expect: Array<{ surface: SurfaceId; mode?: BreakMode }> }> = [
  { key: 'runbook', title: 'Payments incident runbook', labels: ['runbook'], body: () => '<h2>When payments fail</h2><p>1. Check the gateway status page. 2. Page the vendor (contact list in Vendor contracts). 3. Fail over to the backup processor.</p>',
    expect: [{ surface: 'C1', mode: 'ORPHANS' }, { surface: 'C6', mode: 'KNOWLEDGE' }] },
  { key: 'rota', title: 'On-call rota', restrict: 'update', body: () => '<p>Week 1: payments team. Week 2: platform team.</p>', expect: [{ surface: 'C1' }, { surface: 'C2', mode: 'LOCKS' }] },
  { key: 'vendor', title: 'Vendor contracts', restrict: 'read', body: () => '<p>Gateway contract renews 1 March. Escalation contact: see the signed PDF.</p>', expect: [{ surface: 'C1' }, { surface: 'C3', mode: 'DARK' }] },
  { key: 'release', title: 'Release checklist', body: (me) => `<p>Before each release:</p><ac:task-list><ac:task><ac:task-status>incomplete</ac:task-status><ac:task-body>Update this checklist for the new deploy tool <ac:link><ri:user ri:account-id="${me}" /></ac:link></ac:task-body></ac:task></ac:task-list>`,
    expect: [{ surface: 'C1' }, { surface: 'C6', mode: 'KNOWLEDGE' }] },
  { key: 'release-web', title: 'Release checklist: web', parent: 'release', body: () => '<p>Purge the CDN after deploy.</p>', expect: [{ surface: 'C1' }] },
  { key: 'release-mobile', title: 'Release checklist: mobile', parent: 'release', body: () => '<p>Bump the build number in both stores.</p>', expect: [{ surface: 'C1' }] },
  // C8 (mentions) only fires for pages someone else owns; the demo leaver owns this one, so it is a C1 finding.
  { key: 'contacts', title: 'Team contacts', body: (me) => `<p>Payments questions: <ac:link><ri:user ri:account-id="${me}" /></ac:link></p>`, expect: [{ surface: 'C1' }] },
];

/** Confluence items 9–15, one item per call so each call stays well under the time limit. */
async function confluenceStep(http: Http, st: SeedState, me: string, made: (o: SeedObject, ...exp: Array<Omit<Expected, 'title'>>) => void) {
  const i = st.step - CONFLUENCE_STEP;
  if (i === 0) {
    const probe = await http.request('confluence', 'GET', '/wiki/api/v2/spaces?limit=1').catch(() => ({ status: 0 }));
    if (probe.status !== 200) { st.log.push('Confluence is not on this site: skipped the Confluence demo data.'); st.done = true; return; }
    for (let n = 1; !st.spaceId; n++) {
      const key = nth(DEMO_SPACE_KEY, n);
      try {
        const sp = await http.json<{ id: number | string; key: string }>('confluence', 'POST', '/wiki/rest/api/space', {
          key, name: nth('Loose Ends Demo', n), description: { plain: { value: DEMO_LABEL, representation: 'plain' } },
        });
        st.spaceId = String(sp.id);
        st.spaceKey = key;
      } catch (e) {
        if (taken(e) && n < MAX_KEY_TRIES) continue;
        if (e instanceof HttpError && e.status === 400) throw new Error(`Could not create space ${key}: ${e.excerpt}. If a space with that key exists, remove it first.`);
        throw e;
      }
    }
    made({ kind: 'space', id: st.spaceKey!, title: 'Loose Ends Demo' }, { surface: 'C4', id: st.spaceKey!, mode: 'LOCKS' });
    st.step++;
    return;
  }
  const spec = PAGES[i - 1];
  if (!spec) {
    // 15. the task in "Release checklist" is assigned to me through the mention in its body.
    const releaseId = st.pages?.release;
    if (releaseId) {
      const tasks = await http.json<{ results?: Array<{ id: string | number }> }>('confluence', 'GET', p`/wiki/api/v2/tasks?page-id=${releaseId}&limit=10`);
      for (const t of tasks.results ?? []) st.expected.push({ surface: 'C7', id: String(t.id), mode: 'STALE', title: 'Task in Release checklist' });
      if (!tasks.results?.length) st.log.push('Note: the Release checklist task was not found yet; the live check will not expect it.');
    }
    st.done = true;
    return;
  }
  st.pages ??= {};
  const body: Record<string, unknown> = { spaceId: st.spaceId, status: 'current', title: spec.title, body: { representation: 'storage', value: spec.body(me) } };
  if (spec.parent && st.pages[spec.parent]) body.parentId = st.pages[spec.parent];
  const page = await http.json<{ id: string | number }>('confluence', 'POST', '/wiki/api/v2/pages', body);
  const id = String(page.id);
  st.pages[spec.key] = id;
  if (spec.labels?.length) await http.json('confluence', 'POST', p`/wiki/rest/api/content/${id}/label`, spec.labels.map((name) => ({ prefix: 'global', name })));
  if (spec.restrict) {
    const ops = spec.restrict === 'read' ? ['read', 'update'] : ['update'];
    await http.json('confluence', 'PUT', p`/wiki/rest/api/content/${id}/restriction`, ops.map((operation) => ({ operation, restrictions: { user: [{ type: 'known', accountId: me }], group: [] } })));
  }
  made({ kind: 'page', id, title: spec.title }, ...spec.expect.map((e) => ({ ...e, id })));
  st.step++;
}
