// "Load demo data" (plan §18.2, Jira items 1–8, 16, 18). Everything is created as the admin running it
// (asUser), who becomes the demo leaver. Each created id is recorded with the finding it should produce,
// and removal only touches recorded ids (never a name search).
import { DEMO_LABEL, DEMO_PROJECT_KEY } from '../../shared/brand';
import type { BreakMode, SurfaceId } from '../../shared/types';
import { type Http, HttpError, p } from '../http';
import type { Repo } from '../store/repo';

export interface SeedObject { kind: 'project' | 'component' | 'issue' | 'filter' | 'board' | 'dashboard'; id: string; title: string }
export interface Expected { surface: SurfaceId; id: string; mode?: BreakMode; title: string }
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
}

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

const adf = (text: string) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const plusDays = (now: number, d: number) => new Date(now + d * 86_400_000).toISOString().slice(0, 10);

export async function seedStep(http: Http, repo: Repo, me: string, now: () => number = Date.now): Promise<SeedState> {
  const st: SeedState = (await repo.getKv<SeedState>(SEED_KEY)) ?? {
    step: 0, issuesMade: 0, me, components: {}, filters: {}, created: [], expected: [], log: [], done: false,
  };
  if (st.done) return st;
  if (st.me !== me) throw new Error('Demo data was loaded by another admin. Remove it first (as them), or ask them to.');
  const made = (o: SeedObject, ...exp: Array<Omit<Expected, 'title'>>) => {
    st.created.push(o);
    for (const e of exp) st.expected.push({ ...e, title: o.title });
    st.log.push(`Created ${o.kind} "${o.title}"`);
  };
  const save = async () => { await repo.setKv(SEED_KEY, st); return st; };
  const start = now();

  while (!st.done && now() - start < 10_000) {
    switch (st.step) {
      case 0: { // 1. project, lead = me, default assignee = lead (J7 MISROUTES); creator lands in Administrators (J11)
        try {
          const pr = await http.json<{ id: number | string; key: string }>('jira', 'POST', '/rest/api/3/project', {
            key: DEMO_PROJECT_KEY, name: PROJECT_NAME, projectTypeKey: 'software',
            projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic', leadAccountId: me, assigneeType: 'PROJECT_LEAD',
          });
          st.projectId = String(pr.id);
        } catch (e) {
          if (e instanceof HttpError && e.status === 400) throw new Error(`Could not create project ${DEMO_PROJECT_KEY}: ${e.excerpt}. If a project with that key exists, remove or rename it first.`);
          throw e;
        }
        made({ kind: 'project', id: DEMO_PROJECT_KEY, title: PROJECT_NAME }, { surface: 'J7', id: DEMO_PROJECT_KEY, mode: 'MISROUTES' });
        st.step++;
        break;
      }
      case 1: { // the kanban template makes a board on its own filter, both owned by me
        const boards = await http.json<{ values?: Array<{ id: number; name: string }> }>('jira', 'GET', p`/rest/agile/1.0/board?projectKeyOrId=${DEMO_PROJECT_KEY}`);
        for (const b of boards.values ?? []) {
          const cfg = await http.json<{ filter?: { id?: string | number; name?: string } }>('jira', 'GET', p`/rest/agile/1.0/board/${b.id}/configuration`);
          if (cfg.filter?.id !== undefined) made({ kind: 'filter', id: String(cfg.filter.id), title: cfg.filter.name ?? 'Board filter' }, { surface: 'J1', id: String(cfg.filter.id) });
          made({ kind: 'board', id: String(b.id), title: b.name }, { surface: 'J5', id: String(b.id) });
        }
        // Administrators role: the creator is its only user unless the site adds groups (J11 LOCKS when sole).
        st.step++;
        break;
      }
      case 2: { // 2. components
        for (const [name, assigneeType, mode] of [['Payments', 'COMPONENT_LEAD', 'MISROUTES'], ['Onboarding', 'PROJECT_DEFAULT', 'ORPHANS']] as const) {
          const c = await http.json<{ id: string }>('jira', 'POST', '/rest/api/3/component', { name, project: DEMO_PROJECT_KEY, leadAccountId: me, assigneeType, description: DEMO_LABEL });
          st.components[name] = String(c.id);
          made({ kind: 'component', id: String(c.id), title: `${name} (${DEMO_PROJECT_KEY})` }, { surface: 'J8', id: String(c.id), mode });
        }
        st.step++;
        break;
      }
      case 3: { // 3. eight work items assigned to me, three per pass
        for (const spec of ISSUES.slice(st.issuesMade, st.issuesMade + 3)) {
          const fields: Record<string, unknown> = {
            project: { key: DEMO_PROJECT_KEY }, issuetype: { name: 'Task' }, summary: spec.summary,
            assignee: { accountId: me }, labels: [DEMO_LABEL],
          };
          if (spec.component) fields.components = [{ id: st.components[spec.component] }];
          const extras: Record<string, unknown> = {};
          if (spec.priority) extras.priority = { name: spec.priority };
          if (spec.dueInDays !== undefined) extras.duedate = plusDays(now(), spec.dueInDays);
          let issue: { key: string };
          try {
            issue = await http.json('jira', 'POST', '/rest/api/3/issue', { fields: { ...fields, ...extras } });
          } catch (e) {
            if (!(e instanceof HttpError && e.status === 400) || Object.keys(extras).length === 0) throw e;
            issue = await http.json('jira', 'POST', '/rest/api/3/issue', { fields }); // priority/due date not on the screen
            st.log.push(`Note: ${spec.summary} created without priority/due date (${e.excerpt})`);
          }
          if (spec.comment) await http.json('jira', 'POST', p`/rest/api/3/issue/${issue.key}/comment`, { body: adf(spec.comment) });
          made({ kind: 'issue', id: issue.key, title: `${issue.key} ${spec.summary}` }, { surface: 'J9', id: issue.key });
          st.issuesMade++;
        }
        if (st.issuesMade >= ISSUES.length) st.step++;
        break;
      }
      case 4: { // 4–6. filters
        const specs = [
          { name: 'LEOPS open payments', jql: `project = ${DEMO_PROJECT_KEY} AND component = Payments AND statusCategory != Done`, share: [{ type: 'project', project: { id: st.projectId } }] },
          { name: 'My triage (private)', jql: `project = ${DEMO_PROJECT_KEY} AND assignee = currentUser() ORDER BY priority DESC`, share: [] },
          { name: 'Exec weekly', jql: `project = ${DEMO_PROJECT_KEY} AND updated >= -7d`, share: [{ type: 'authenticated' }] },
        ];
        for (const f of specs) {
          const made1 = await http.json<{ id: string }>('jira', 'POST', '/rest/api/3/filter', { name: f.name, jql: f.jql, description: DEMO_LABEL, sharePermissions: f.share });
          st.filters[f.name] = String(made1.id);
          made({ kind: 'filter', id: String(made1.id), title: f.name }, { surface: 'J1', id: String(made1.id) });
        }
        st.step++;
        break;
      }
      case 5: { // 7. board on the shared filter
        const b = await http.json<{ id: number; name: string }>('jira', 'POST', '/rest/agile/1.0/board', {
          name: 'LEOPS Kanban', type: 'kanban', filterId: Number(st.filters['LEOPS open payments']), location: { type: 'project', projectKeyOrId: DEMO_PROJECT_KEY },
        });
        made({ kind: 'board', id: String(b.id), title: b.name }, { surface: 'J5', id: String(b.id) });
        st.step++;
        break;
      }
      case 6: { // 8. dashboard shared with logged-in users (gadgets: J4, later phase)
        const d = await http.json<{ id: string; name: string }>('jira', 'POST', '/rest/api/3/dashboard', {
          name: 'Exec overview', description: DEMO_LABEL, sharePermissions: [{ type: 'authenticated' }], editPermissions: [],
        });
        made({ kind: 'dashboard', id: String(d.id), title: 'Exec overview' }, { surface: 'J3', id: String(d.id) });
        st.step++;
        break;
      }
      case 7: { // 18. offboarding ticket (not assigned to me, so it is not itself a finding)
        const me1 = await http.json<{ displayName?: string }>('jira', 'GET', p`/rest/api/3/user?accountId=${me}`);
        const t = await http.json<{ key: string }>('jira', 'POST', '/rest/api/3/issue', {
          fields: { project: { key: DEMO_PROJECT_KEY }, issuetype: { name: 'Task' }, summary: `Offboard: ${me1.displayName ?? 'demo leaver'}`, labels: [DEMO_LABEL], assignee: null },
        });
        st.ticketKey = t.key;
        made({ kind: 'issue', id: t.key, title: `${t.key} Offboard ticket` });
        st.step++;
        st.done = true;
        st.log.push('Demo data ready.');
        break;
      }
      default:
        st.done = true;
    }
    await save();
  }
  return save();
}

/** Remove recorded demo objects in reverse order. Pages are not touched here (Confluence: later phase). */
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
    }[o.kind];
    try {
      await http.json('jira', 'DELETE', path);
      log.push(`Removed ${o.kind} "${o.title}"`);
    } catch (e) {
      if (!(e instanceof HttpError && e.missing)) throw e;
      log.push(`Already gone: ${o.kind} "${o.title}"`);
    }
    st.created.pop();
    await repo.setKv(SEED_KEY, st);
  }
  const done = st.created.length === 0;
  if (done) await repo.deleteKv(SEED_KEY);
  return { done, log };
}
