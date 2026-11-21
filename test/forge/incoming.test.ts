import { describe, expect, it } from 'vitest';
import { jiraAdapters } from '../../src/forge/executor/jira';
import { createHttp } from '../../src/forge/http';
import { caseService } from '../../src/forge/service';
import { demoSite, fakeTransport } from './fake-jira';
import { memoryRepo } from './memory-repo';

const L = 'acc-leaver';
const MAYA = 'acc-maya';
const ROW = 'J1:20001';

function setup() {
  const site = demoSite();
  let t = Date.parse('2026-12-01T09:00:00Z');
  let n = 0;
  const http = createHttp(fakeTransport(site), { sleep: async () => {} });
  const repo = memoryRepo();
  const as = (actor: string) => caseService({ repo, http, actor, siteUrl: 'https://fake.atlassian.net', adapters: jiraAdapters(http), now: () => (t += 1000), newId: () => `id-${++n}`, budgetMs: 60_000 });
  return { site, admin: as('acc-admin'), maya: as(MAYA), priya: as('acc-priya') };
}

async function planned(admin: ReturnType<typeof setup>['admin']) {
  const c = await admin.createCase({ leaverId: L });
  await admin.startScan(c.id);
  for (let i = 0; i < 60; i++) { const r = await admin.scanStep(c.id); if ('done' in r && r.done) break; }
  await admin.setDecision(c.id, ROW, { kind: 'TRANSFER', to: MAYA, by: 'x' });
  return c;
}

async function execute(admin: ReturnType<typeof setup>['admin'], caseId: string) {
  await admin.buildPlan(caseId);
  await admin.approve(caseId);
  await admin.dryRunStep(caseId);
  for (let i = 0; i < 10; i++) { const r = await admin.execStep(caseId); if ('done' in r && r.done) break; }
  return (await admin.view(caseId)).plan.find((i) => i.action === 'FILTER_OWNER' && i.ref.id === '20001')!;
}

describe('incoming handovers', () => {
  it('shows a successor only their own items, and only once the case is announced', async () => {
    const { admin, maya, priya } = setup();
    const c = await planned(admin);
    expect(await maya.incoming(MAYA)).toEqual([]); // confidential
    await admin.announce(c.id);
    const mine = await maya.incoming(MAYA);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.items.map((i) => i.rowKey)).toEqual([ROW]);
    expect(mine[0]!.items[0]!.kind).toBe('TRANSFER');
    expect(await priya.incoming('acc-priya')).toEqual([]);
    await expect(priya.respond(c.id, ROW, 'accepted')).rejects.toThrow(/not planned for you/);
  });

  it('a decline needs a reason, holds the item back at Execute and shows to the admin; accepting lets it run', async () => {
    const { admin, maya, site } = setup();
    const c = await planned(admin);
    await admin.announce(c.id);
    await expect(maya.respond(c.id, ROW, 'declined', ' ')).rejects.toThrow(/why/);
    await maya.respond(c.id, ROW, 'declined', 'I am on leave in December');
    expect((await admin.view(c.id)).acceptances[ROW]).toMatchObject({ to: MAYA, state: 'declined', reason: 'I am on leave in December' });
    const held = await execute(admin, c.id);
    expect(held.state).toBe('APPROVED');
    expect(held.error).toMatch(/Declined by the successor: I am on leave/);
    expect(site.filters.find((f) => f.id === '20001')!.owner).toBe(L);
    await maya.respond(c.id, ROW, 'accepted');
    for (let i = 0; i < 10; i++) { const r = await admin.execStep(c.id); if ('done' in r && r.done) break; }
    const ran = (await admin.view(c.id)).plan.find((i) => i.id === held.id)!;
    expect(ran.state).toBe('VERIFIED');
    expect(ran.error).toBeUndefined();
    expect(site.filters.find((f) => f.id === '20001')!.owner).toBe(MAYA);
  });

  it('with requireAcceptance, unanswered items wait; without it they run', async () => {
    const { admin, site } = setup();
    await admin.saveSettings({ requireAcceptance: true });
    const c = await planned(admin);
    const item = await execute(admin, c.id);
    expect(item.error).toMatch(/Waiting for the successor/);
    expect(site.filters.find((f) => f.id === '20001')!.owner).toBe(L);
    await admin.saveSettings({ requireAcceptance: false });
    for (let i = 0; i < 10; i++) { const r = await admin.execStep(c.id); if ('done' in r && r.done) break; }
    expect(site.filters.find((f) => f.id === '20001')!.owner).toBe(MAYA);
  });
});
