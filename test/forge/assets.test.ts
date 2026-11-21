import { describe, expect, it } from 'vitest';
import { jiraAdapters } from '../../src/forge/executor/jira';
import { createHttp } from '../../src/forge/http';
import { aqlString } from '../../src/forge/collectors/assets';
import { caseService } from '../../src/forge/service';
import { demoSite, fakeTransport, type FakeSite } from './fake-jira';
import { memoryRepo } from './memory-repo';

const L = 'acc-leaver';

async function scanned(site: FakeSite) {
  let t = Date.parse('2026-12-01T09:00:00Z');
  let n = 0;
  const http = createHttp(fakeTransport(site), { sleep: async () => {} });
  const svc = caseService({ repo: memoryRepo(), http, actor: 'acc-admin', siteUrl: 'https://fake.atlassian.net', adapters: jiraAdapters(http), now: () => (t += 1000), newId: () => `id-${++n}`, budgetMs: 60_000 });
  const c = await svc.createCase({ leaverId: L });
  await svc.startScan(c.id);
  for (let i = 0; i < 80; i++) { const r = await svc.scanStep(c.id); if ('done' in r && r.done) break; }
  return svc.view(c.id);
}

describe('Assets (X3)', () => {
  it('escapes AQL strings', () => {
    expect(aqlString('Owner "main"')).toBe('"Owner \\"main\\""');
  });

  it('finds objects whose person attribute names the leaver, across attributes and pages, without keeping emails', async () => {
    const site = demoSite();
    const objects = Array.from({ length: 55 }, (_, i) => ({ id: String(i + 1), label: `Laptop ${i + 1}`, type: 'Laptop', attr: 'Owner', user: L }));
    site.assets = { attrs: ['Owner', 'Approver'], objects: [...objects, { id: '900', label: 'VPN licence', type: 'Licence', attr: 'Approver', user: L }, { id: '901', label: 'Priya phone', type: 'Phone', attr: 'Owner', user: 'acc-priya' }] };
    const v = await scanned(site);
    const x3 = v.analysis!.findings.filter((f) => f.surface === 'X3');
    expect(x3).toHaveLength(56);
    expect(x3.every((f) => f.mode === 'STALE')).toBe(true);
    expect(v.snapshot!.coverage.find((c) => c.surface === 'X3')).toMatchObject({ status: 'complete', found: 56 });
    expect(JSON.stringify(v)).not.toContain('example.com');
  });

  it('is "not on this site" without Assets, and says so when no attribute holds a person', async () => {
    const none = await scanned(demoSite());
    expect(none.snapshot!.coverage.find((c) => c.surface === 'X3')).toMatchObject({ status: 'skipped', notApplicable: true });
    const site = demoSite();
    site.assets = { attrs: [], objects: [] };
    const empty = await scanned(site);
    expect(empty.snapshot!.coverage.find((c) => c.surface === 'X3')!.reason).toMatch(/no Assets attribute/);
  });
});
