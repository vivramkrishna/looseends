import { describe, expect, it } from 'vitest';
import { createHttp } from '../../src/forge/http';
import { CONTINUITY_KEY, type ContinuityState, continuityStep, startContinuity } from '../../src/forge/continuity';
import { demoSite, fakeTransport } from './fake-jira';
import { memoryRepo } from './memory-repo';

describe('team continuity map', () => {
  it('lists a project\'s people and ranks what would break if each left, writing nothing to the site', async () => {
    const site = demoSite();
    site.users.push({ accountId: 'acc-bot', displayName: 'Some app', active: true, accountType: 'app' });
    site.projects[0]!.roles['10003']!.users.push('acc-bot');
    const http = createHttp(fakeTransport(site), { sleep: async () => {} });
    const repo = memoryRepo();
    const st = await startContinuity(http, repo, 'leops', 'acc-admin', '2026-12-01T09:00:00Z');
    expect(st.projectKey).toBe('LEOPS');
    expect(st.people.map((x) => x.accountId).sort()).toEqual(['acc-leaver', 'acc-maya']);
    expect(st.people.find((x) => x.accountId === 'acc-leaver')!.why).toContain('project lead');
    let s: ContinuityState | undefined = st;
    for (let i = 0; i < 5 && s && !s.done; i++) s = await continuityStep({ http, repo, actor: 'acc-admin', siteUrl: 'https://fake.atlassian.net', budgetMs: 60_000 });
    expect(s!.done).toBe(true);
    const leaver = s!.results['acc-leaver']!;
    expect(leaver.blocking).toBeGreaterThan(0);
    expect(leaver.partial).toBe(false);
    expect(leaver.top.length).toBeGreaterThan(0);
    // Maya is the only member of the Member role: that locks too.
    expect(s!.results['acc-maya']!.top[0]).toMatchObject({ title: 'Member role in LEOPS', mode: 'LOCKS' });
    expect(s!.results['acc-maya']!.name).not.toBe('Unknown user');
    expect(site.calls.some((c) => / (PUT|DELETE) /.test(c) || (/ POST /.test(c) && !c.includes('/search/')))).toBe(false);
    expect(await repo.listCases()).toEqual([]);
    expect((await repo.getKv<ContinuityState>(CONTINUITY_KEY))!.done).toBe(true);
  });

  it('refuses a bad key and a project it cannot see', async () => {
    const http = createHttp(fakeTransport(demoSite()), { sleep: async () => {} });
    await expect(startContinuity(http, memoryRepo(), 'x y', 'a', 'now')).rejects.toThrow(/project key/);
    await expect(startContinuity(http, memoryRepo(), 'NOPE', 'a', 'now')).rejects.toThrow(/No project NOPE/);
  });
});
