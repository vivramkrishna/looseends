import { describe, expect, it } from 'vitest';
import { createHttp } from '../../src/forge/http';
import { startSweep, SWEEP_LAST, type SweepState, sweepStep } from '../../src/forge/sweep';
import { demoSite, fakeTransport } from './fake-jira';
import { memoryRepo } from './memory-repo';

describe('orphan sweep', () => {
  it('lists what deactivated accounts still own or lead, resuming across steps', async () => {
    const s = demoSite();
    s.users.push({ accountId: 'acc-gone', displayName: 'Former Fred', active: false, accountType: 'atlassian' });
    s.filters.push({ id: '29001', name: 'Fred triage', owner: 'acc-gone', jql: 'x', shares: [] });
    s.dashboards.push({ id: '39001', name: 'Fred board', owner: 'acc-gone', shares: [{ type: 'loggedin' }] });
    s.projects.push({ key: 'OLD', name: 'Old project', lead: 'acc-gone', assigneeType: 'PROJECT_LEAD', roles: {} });
    s.components.push({ id: '19001', name: 'Legacy', project: 'OLD', lead: 'acc-gone', assigneeType: 'COMPONENT_LEAD' });
    const http = createHttp(fakeTransport(s), { sleep: async () => {} });
    const repo = memoryRepo();
    await startSweep(repo, 'acc-admin', '2026-12-01T09:00:00Z');
    let t = 0;
    let st: SweepState | undefined;
    for (let i = 0; i < 20; i++) {
      // A tiny budget forces one page per call, so resuming is exercised.
      st = await sweepStep(http, repo, 'https://fake.atlassian.net', 'app', { budgetMs: 1, now: () => (t += 5) });
      if (st?.phase === 'done') break;
    }
    expect(st?.phase).toBe('done');
    const last = await repo.getKv<SweepState>(SWEEP_LAST);
    expect(Object.keys(last!.owners)).toEqual(['acc-gone']); // active owners (the leaver, Priya) are not listed
    expect(last!.owners['acc-gone']!.objects.map((o) => `${o.surface}:${o.id}`).sort()).toEqual(['J1:29001', 'J3:39001', 'J7:OLD', 'J8:19001']);
    expect(last!.owners['acc-gone']!.name).toBe('Former Fred');
    expect(s.calls.every((c) => c.startsWith('app '))).toBe(true); // the weekly run reads as the app
  });
});
