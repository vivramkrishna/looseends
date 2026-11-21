import { describe, expect, it } from 'vitest';
import { jiraAdapters } from '../../src/forge/executor/jira';
import { createHttp } from '../../src/forge/http';
import { gadgetFilterIds } from '../../src/forge/collectors/jira';
import { caseService } from '../../src/forge/service';
import { demoSite, fakeTransport, type FakeSite } from './fake-jira';
import { memoryRepo } from './memory-repo';

const L = 'acc-leaver';

async function scanned(site: FakeSite) {
  let t = Date.parse('2026-12-01T09:00:00Z');
  let n = 0;
  const http = createHttp(fakeTransport(site), { sleep: async () => {} });
  const svc = caseService({
    repo: memoryRepo(), http, actor: 'acc-admin', siteUrl: 'https://fake.atlassian.net', adapters: jiraAdapters(http),
    now: () => (t += 1000), newId: () => `id-${++n}`, budgetMs: 60_000,
  });
  const c = await svc.createCase({ leaverId: L });
  await svc.startScan(c.id);
  for (let i = 0; i < 50; i++) {
    const r = await svc.scanStep(c.id);
    if ('done' in r && r.done) break;
  }
  return svc.view(c.id);
}

describe('gadget filter ids (J4)', () => {
  it('reads "filter-<id>" from any setting, as Jira stores it', () => {
    expect(gadgetFilterIds({ filterId: 'filter-10005', num: '10' })).toEqual(['10005']);
    expect(gadgetFilterIds({ projectOrFilterId: 'filter-7', statType: 'assignees' })).toEqual(['7']);
    expect(gadgetFilterIds({ projectOrFilterId: 'project-10000' })).toEqual([]);
    expect(gadgetFilterIds(null)).toEqual([]);
  });
});

describe('J4 and J2 on a fake site', () => {
  it('flags a colleague\'s dashboard whose gadget reads the leaver\'s private filter, and the group email they set up', async () => {
    const site = demoSite();
    site.dashboards.push({
      id: '30012', name: 'Priya team board', owner: 'acc-priya', shares: [{ type: 'loggedin' }],
      gadgets: [{ id: 1, config: { filterId: 'filter-20002', isConfigured: 'true' } }, { id: 2 }, { id: 3, config: { filterId: 'filter-99999' } }],
    });
    site.dashboards.push({ id: '30013', name: 'Uses a shared filter', owner: 'acc-priya', shares: [{ type: 'loggedin' }], gadgets: [{ id: 4, config: { projectOrFilterId: 'filter-20003' } }] });
    site.filters[0]!.subscriptions = [{ id: 1, user: L, group: 'finance' }, { id: 2, user: L }];
    site.filters.push({ id: '20009', name: 'Priya open', owner: 'acc-priya', jql: 'project = OTHER', shares: [{ type: 'loggedin' }], subscriptions: [{ id: 3, user: L, group: 'ops' }, { id: 4, user: 'acc-priya', group: 'ops' }] });
    const v = await scanned(site);
    const keys = v.analysis!.findings.map((f) => `${f.surface}:${f.ref.id}:${f.mode}`);
    expect(keys).toContain('J4:30012:BREAKS');
    expect(keys).not.toContain('J4:30013:BREAKS'); // the filter is shared, viewers keep it
    expect(keys).toContain('J1:20002:DARK');
    expect(keys.filter((k) => k.startsWith('J2:')).sort()).toEqual(['J2:20001:1:BREAKS', 'J2:20009:3:BREAKS']);
    const cov = Object.fromEntries(v.snapshot!.coverage.map((x) => [x.surface, x.status]));
    expect(cov).toMatchObject({ J2: 'complete', J4: 'complete' });
  });

  it('says why J4 has nothing to check when the person owns no filters', async () => {
    const site = demoSite();
    site.filters = site.filters.filter((f) => f.owner !== L);
    const v = await scanned(site);
    expect(v.snapshot!.coverage.find((x) => x.surface === 'J4')!.reason).toMatch(/owns no filters/);
  });
});
