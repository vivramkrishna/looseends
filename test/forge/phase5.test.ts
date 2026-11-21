import { describe, expect, it } from 'vitest';
import { verifyChain } from '../../src/shared/audit';
import { jiraAdapters } from '../../src/forge/executor/jira';
import { createHttp } from '../../src/forge/http';
import { caseService, SIMULATED_SUCCESSOR } from '../../src/forge/service';
import { demoSite, fakeTransport } from './fake-jira';
import { memoryRepo } from './memory-repo';

const L = 'acc-leaver';

function setup() {
  const s = demoSite();
  let t = Date.parse('2026-12-01T09:00:00Z');
  let n = 0;
  const http = createHttp(fakeTransport(s), { sleep: async () => {} });
  const repo = memoryRepo();
  const svc = caseService({ repo, http, actor: 'acc-admin', siteUrl: 'https://fake.atlassian.net', adapters: jiraAdapters(http), now: () => (t += 1000), newId: () => `id-${++n}`, budgetMs: 60_000 });
  return { s, repo, svc };
}
async function scan(svc: ReturnType<typeof setup>['svc'], caseId: string) {
  await svc.startScan(caseId);
  for (let i = 0; i < 60; i++) { const r = await svc.scanStep(caseId); if ('done' in r && r.done) return; }
}

describe('delete purges the case', () => {
  it('removes snapshot, plan and decisions; audit payloads become {purged: true} and the chain still verifies', async () => {
    const { repo, svc } = setup();
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    await svc.setDecision(c.id, 'J1:20001', { kind: 'TRANSFER', to: 'acc-maya', by: 'x' });
    await svc.buildPlan(c.id);
    await svc.deleteCase(c.id);
    expect(await repo.listObjects(c.id)).toEqual([]);
    expect(await repo.listPlan(c.id)).toEqual([]);
    expect(await repo.getKv(`decisions:${c.id}`)).toBeUndefined();
    expect(await svc.listCases()).toEqual([]);
    const entries = await svc.auditLog(c.id);
    expect(entries.slice(0, -1).every((e) => JSON.stringify(e.payload) === '{"purged":true}')).toBe(true);
    expect(JSON.stringify(entries)).not.toContain('acc-maya');
    expect(verifyChain(await svc.auditLog())).toEqual({ ok: true, count: (await svc.auditLog()).length });
  });
});

describe('simulated successor (demo only)', () => {
  it('plans and dry-runs every row, then Execute skips them and writes nothing', async () => {
    const { s, svc } = setup();
    const real = await svc.createCase({ leaverId: L });
    await expect(svc.simulateSuccessor(real.id)).rejects.toThrow(/only for the demo/);
    const c = await svc.createCase({ leaverId: L, isDemo: true });
    await scan(svc, c.id);
    expect(await svc.simulateSuccessor(c.id)).toBeGreaterThan(5);
    const plan = await svc.buildPlan(c.id);
    expect(plan.blocked).toEqual([]);
    await svc.approve(c.id);
    const dry = await svc.dryRunStep(c.id);
    expect('done' in dry && dry.done).toBe(true);
    const before = JSON.stringify({ f: s.filters, p: s.projects, i: s.issues, c: s.components, d: s.dashboards });
    for (let i = 0; i < 10; i++) { const r = await svc.execStep(c.id); if ('done' in r && r.done) break; }
    expect(JSON.stringify({ f: s.filters, p: s.projects, i: s.issues, c: s.components, d: s.dashboards })).toBe(before);
    const items = (await svc.view(c.id)).plan.filter((i) => i.to === SIMULATED_SUCCESSOR && i.action !== 'KNOWLEDGE_TASK');
    expect(items.length).toBeGreaterThan(5);
    expect(items.every((i) => i.state === 'SKIPPED' && /dry run only/.test(i.error ?? ''))).toBe(true);
  });
});
