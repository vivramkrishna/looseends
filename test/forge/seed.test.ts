import { describe, expect, it } from 'vitest';
import type { Http } from '../../src/forge/http';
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
