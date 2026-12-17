import { describe, expect, it } from 'vitest';
import { HttpError, type Http } from '../../src/forge/http';
import { SEED_KEY, seedStep, type SeedState } from '../../src/forge/seed';
import { memoryRepo } from './memory-repo';

/** A fake Jira for the filter step: records every filter's JQL, and knows whether the Components field exists. */
function fakeJira(hasComponents: boolean) {
  const jql: string[] = [];
  let id = 100;
  const http: Http = {
    async request() { throw new Error('not used'); },
    async json<T>(_product: string, method: string, path: string, body?: unknown): Promise<T> {
      if (method === 'GET' && path === '/rest/api/3/field') {
        return [{ id: 'summary', clauseNames: ['summary'] }, ...(hasComponents ? [{ id: 'components', clauseNames: ['component'] }] : [])] as T;
      }
      if (method === 'POST' && path === '/rest/api/3/filter') {
        const q = (body as { jql: string }).jql;
        // Jira refuses a JQL clause for a field the site doesn't have (seen live on looseends-clean, 15 Dec 2026).
        if (!hasComponents && /\bcomponent\b/.test(q)) throw new Error("400 on /rest/api/3/filter: Field 'component' does not exist");
        jql.push(q);
        return { id: String(id++) } as T;
      }
      throw new Error(`stop at ${method} ${path}`); // the next step (board) is not part of this test
    },
  };
  return { http, jql };
}

const atFilterStep = (): SeedState => ({
  step: 4, issuesMade: 8, me: 'me', projectId: '10000', projectKey: 'LEOPS2', components: { Payments: '1', Onboarding: '2' },
  filters: {}, created: [], expected: [], log: [], done: false,
});

describe('seed: demo filters', () => {
  it('uses the component clause when the site has the Components field', async () => {
    const repo = memoryRepo();
    await repo.setKv(SEED_KEY, atFilterStep());
    const site = fakeJira(true);
    await expect(seedStep(site.http, repo, 'me')).rejects.toThrow(/stop at/);
    expect(site.jql[0]).toContain('component = Payments');
  });

  it('still creates the payments filter when the site has no Components field', async () => {
    const repo = memoryRepo();
    await repo.setKv(SEED_KEY, atFilterStep());
    const site = fakeJira(false);
    await expect(seedStep(site.http, repo, 'me')).rejects.toThrow(/stop at/);
    expect(site.jql).toHaveLength(3);
    expect(site.jql[0]).not.toMatch(/\bcomponent\b/);
    expect(site.jql[0]).toContain('project = LEOPS2');
    const st = await repo.getKv<SeedState>(SEED_KEY);
    expect(Object.keys(st!.filters)).toEqual(['LEOPS open payments', 'My triage (private)', 'Exec weekly']);
    expect(st!.log.join('\n')).toMatch(/Components/);
  });
});

/** A fake Jira where this admin already owns some filters by name (another demo on the same site, 17 Dec 2026). */
function jiraWithFilters(owned: string[], failOn?: string) {
  const names = new Set(owned);
  const made: string[] = [];
  let id = 200;
  const http: Http = {
    async request() { throw new Error('not used'); },
    async json<T>(_product: string, method: string, path: string, body?: unknown): Promise<T> {
      if (method === 'GET' && path === '/rest/api/3/field') return [{ id: 'components' }] as T;
      if (method === 'POST' && path === '/rest/api/3/filter') {
        const name = (body as { name: string }).name;
        if (name === failOn) { failOn = undefined; throw new HttpError(500, path, 'try again'); }
        // Jira's answer, seen live on looseends-clean production: filter names are unique per owner.
        if (names.has(name)) throw new HttpError(400, path, 'Filter with same name already exists.');
        names.add(name);
        made.push(name);
        return { id: String(id++) } as T;
      }
      throw new Error(`stop at ${method} ${path}`);
    },
  };
  return { http, made };
}

describe('seed: demo filter names', () => {
  it('picks another name when the admin already owns a filter with the demo name', async () => {
    const repo = memoryRepo();
    await repo.setKv(SEED_KEY, atFilterStep());
    const site = jiraWithFilters(['LEOPS open payments']);
    await expect(seedStep(site.http, repo, 'me')).rejects.toThrow(/stop at/);
    expect(site.made).toEqual(['LEOPS open payments (LEOPS2)', 'My triage (private)', 'Exec weekly']);
    const st = await repo.getKv<SeedState>(SEED_KEY);
    expect(Object.keys(st!.filters)).toEqual(['LEOPS open payments', 'My triage (private)', 'Exec weekly']);
    expect(st!.created.map((o) => o.title)).toContain('LEOPS open payments (LEOPS2)');
  });

  it('does not re-create filters already made when the step is retried', async () => {
    const repo = memoryRepo();
    await repo.setKv(SEED_KEY, atFilterStep());
    const site = jiraWithFilters([], 'Exec weekly');
    await expect(seedStep(site.http, repo, 'me')).rejects.toThrow(/try again/);
    let st = await repo.getKv<SeedState>(SEED_KEY);
    expect(st!.created.map((o) => o.title)).toEqual(['LEOPS open payments', 'My triage (private)']); // saved, so Remove finds them
    await expect(seedStep(site.http, repo, 'me')).rejects.toThrow(/stop at/);
    expect(site.made).toEqual(['LEOPS open payments', 'My triage (private)', 'Exec weekly']);
    st = await repo.getKv<SeedState>(SEED_KEY);
    expect(st!.created).toHaveLength(3);
  });
});

describe('seed: demo dashboard name', () => {
  it('picks another name when the admin already owns a dashboard called "Exec overview"', async () => {
    const repo = memoryRepo();
    await repo.setKv(SEED_KEY, { ...atFilterStep(), step: 6, filters: { 'My triage (private)': '7' } });
    const names: string[] = [];
    const http: Http = {
      async request() { throw new Error('not used'); },
      async json<T>(_product: string, method: string, path: string, body?: unknown): Promise<T> {
        if (method === 'POST' && path === '/rest/api/3/dashboard') {
          const name = (body as { name: string }).name;
          // Seen live on looseends-clean production, 17 Dec 2026.
          if (name === 'Exec overview') throw new HttpError(400, path, 'Dashboard with same name already exists.');
          names.push(name);
          return { id: '55', name } as T;
        }
        throw new Error(`stop at ${method} ${path}`); // the gadget is not part of this test
      },
    };
    await expect(seedStep(http, repo, 'me')).rejects.toThrow(/stop at/);
    expect(names).toEqual(['Exec overview (LEOPS2)']);
    const st = await repo.getKv<SeedState>(SEED_KEY);
    expect(st!.created).toEqual([{ kind: 'dashboard', id: '55', title: 'Exec overview (LEOPS2)' }]);
  });
});

/**
 * A fake Jira for the work-item step on a brand-new project, where Jira lags (looseends-clean, Jira-only listed app,
 * 17 Dec 2026): a just-created item can answer 404 "does not exist or you do not have permission" for a moment.
 */
function freshProjectJira(opts: { commentFailures?: number; commentError?: HttpError } = {}) {
  const issues: string[] = [];
  const comments: string[] = [];
  let failures = opts.commentFailures ?? 0;
  const http: Http = {
    async request() { throw new Error('not used'); },
    async json<T>(_product: string, method: string, path: string, body?: unknown): Promise<T> {
      if (method === 'POST' && path === '/rest/api/3/issue') {
        const key = `LEOPS4-${issues.length + 1}`;
        issues.push((body as { fields: { summary: string } }).fields.summary);
        return { key } as T;
      }
      const c = /^\/rest\/api\/3\/issue\/([^/]+)\/comment$/.exec(path);
      if (method === 'POST' && c) {
        if (failures > 0) {
          failures--;
          throw opts.commentError ?? new HttpError(404, path, 'Issue does not exist or you do not have permission to see it.');
        }
        comments.push(c[1]!);
        return {} as T;
      }
      throw new Error(`stop at ${method} ${path}`); // the filter step is not part of these tests
    },
  };
  return { http, issues, comments };
}

const atIssueStep = (): SeedState => ({
  step: 3, issuesMade: 0, me: 'me', projectId: '10000', projectKey: 'LEOPS4', components: { Payments: '1', Onboarding: '2' },
  filters: {}, created: [], expected: [], log: [], done: false,
});
const noWait = async () => {};

describe('seed: work items on a project Jira is still settling', () => {
  it('waits out a "does not exist" answer on a comment and makes every item once', async () => {
    const repo = memoryRepo();
    await repo.setKv(SEED_KEY, atIssueStep());
    const site = freshProjectJira({ commentFailures: 1 });
    await expect(seedStep(site.http, repo, 'me', () => 0, noWait)).rejects.toThrow(/stop at/);
    expect(site.issues).toHaveLength(8);
    expect(new Set(site.issues).size).toBe(8);
    expect(site.comments).toEqual(['LEOPS4-1', 'LEOPS4-4', 'LEOPS4-8']);
  });

  it('records an item before its comment, so a failed comment is posted on resume and the item is not made twice', async () => {
    const repo = memoryRepo();
    await repo.setKv(SEED_KEY, atIssueStep());
    const broken = freshProjectJira({ commentFailures: 1, commentError: new HttpError(500, '/rest/api/3/issue/LEOPS4-1/comment', 'try again') });
    await expect(seedStep(broken.http, repo, 'me', () => 0, noWait)).rejects.toThrow(/500/);
    const after = await repo.getKv<SeedState>(SEED_KEY);
    expect(after!.issuesMade).toBe(1);
    expect(after!.created.map((o) => o.id)).toEqual(['LEOPS4-1']);

    // Resume against the same site: the pending comment goes on LEOPS4-1, and LEOPS4-1 is not created again.
    await expect(seedStep(broken.http, repo, 'me', () => 0, noWait)).rejects.toThrow(/stop at/);
    expect(broken.issues).toHaveLength(8);
    expect(broken.comments).toEqual(['LEOPS4-1', 'LEOPS4-4', 'LEOPS4-8']);
  });

  it('stops making items when the call has used its time, instead of running into the function limit', async () => {
    const repo = memoryRepo();
    await repo.setKv(SEED_KEY, atIssueStep());
    const site = freshProjectJira();
    let t = 0;
    const st = await seedStep(site.http, repo, 'me', () => (t += 4_000), noWait); // every look at the clock costs 4 s
    expect(st.done).toBe(false);
    expect(site.issues.length).toBeGreaterThan(0);
    expect(site.issues.length).toBeLessThan(3);
    expect((await repo.getKv<SeedState>(SEED_KEY))!.issuesMade).toBe(site.issues.length);
  });
});

describe('seed: board lookup right after the project is made', () => {
  it('retries the "browse project permission" answer while the new role settles', async () => {
    const repo = memoryRepo();
    await repo.setKv(SEED_KEY, { ...atIssueStep(), step: 1 });
    let refusals = 1;
    const http: Http = {
      async request() { throw new Error('not used'); },
      async json<T>(_product: string, method: string, path: string): Promise<T> {
        if (method === 'GET' && path.startsWith('/rest/agile/1.0/board?projectKeyOrId=LEOPS4')) {
          if (refusals-- > 0) throw new HttpError(400, path, 'You must have the browse project permission to view this project.');
          return { values: [] } as T;
        }
        throw new Error(`stop at ${method} ${path}`);
      },
    };
    await expect(seedStep(http, repo, 'me', () => 0, noWait)).rejects.toThrow(/stop at .*component/);
    expect((await repo.getKv<SeedState>(SEED_KEY))!.step).toBe(2);
  });
});
