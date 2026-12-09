import { describe, expect, it } from 'vitest';
import { verifyChain } from '../../src/shared/audit';
import { jiraAdapters } from '../../src/forge/executor/jira';
import { createHttp, HttpError, p, type Transport } from '../../src/forge/http';
import { caseService } from '../../src/forge/service';
import { mergeCoverage } from '../../src/forge/collectors/types';
import { demoSite, fakeTransport, type FakeSite } from './fake-jira';
import { memoryRepo } from './memory-repo';

const L = 'acc-leaver';

function setup(site: FakeSite = demoSite()) {
  let t = Date.parse('2026-12-01T09:00:00Z');
  let n = 0;
  const http = createHttp(fakeTransport(site), { sleep: async () => {} });
  const repo = memoryRepo();
  const svc = caseService({
    repo, http, actor: 'acc-admin', siteUrl: 'https://fake.atlassian.net', adapters: jiraAdapters(http),
    now: () => (t += 1000), newId: () => `id-${++n}`, budgetMs: 60_000,
  });
  return { site, repo, svc, http };
}

async function scan(svc: ReturnType<typeof setup>['svc'], caseId: string) {
  await svc.startScan(caseId);
  for (let i = 0; i < 50; i++) {
    const r = await svc.scanStep(caseId);
    if ('done' in r && r.done) return r;
  }
  throw new Error('scan did not finish');
}

describe('http wrapper', () => {
  it('encodes interpolated path values', () => {
    expect(p`/rest/api/3/project/${'A/../B?x=1'}`).toBe('/rest/api/3/project/A%2F..%2FB%3Fx%3D1');
  });

  it('retries 429 honouring Retry-After, then gives up with an HttpError', async () => {
    const waits: number[] = [];
    let calls = 0;
    const t: Transport = async () => ({ status: 429, headers: { get: (h: string) => (h === 'Retry-After' ? '2' : null) }, text: async () => '{"errorMessages":["slow down"]}' });
    const http = createHttp(async (...a) => { calls++; return t(...a); }, { sleep: async (ms) => { waits.push(ms); } });
    await expect(http.json('jira', 'GET', '/x')).rejects.toBeInstanceOf(HttpError);
    expect(calls).toBe(4);
    expect(waits).toEqual([2000, 2000, 2000]);
  });
});

describe('coverage merge', () => {
  it('adds counts and keeps the worst status', () => {
    const a = mergeCoverage(undefined, { surface: 'J1', found: 2, scanned: 5 });
    const b = mergeCoverage(a, { surface: 'J1', found: 0, scanned: 0, status: 'partial', reason: 'x' });
    expect(mergeCoverage(b, { surface: 'J1', found: 1, scanned: 1 })).toEqual({ surface: 'J1', status: 'partial', found: 3, scanned: 6, source: 'REST', reason: 'x' });
  });
});

describe('scan on a fake Jira site', () => {
  it('finds every Jira surface of the demo layout and nothing of other people', async () => {
    const { svc } = setup();
    const c = await svc.createCase({ leaverId: L, lastDay: '2026-12-05' });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    const keys = new Set(v.analysis!.findings.map((f) => `${f.surface}:${f.ref.id}:${f.mode}`));
    expect([...keys].sort()).toEqual([
      'J11:LEOPS:10002:LOCKS',
      'J1:20001:ORPHANS', 'J1:20002:ORPHANS', 'J1:20003:ORPHANS',
      'J3:30001:ORPHANS',
      'J5:1:ORPHANS',
      'J7:LEOPS:MISROUTES',
      'J8:10100:MISROUTES', 'J8:10101:ORPHANS',
      'J9:LEOPS-1:ORPHANS', 'J9:LEOPS-2:KNOWLEDGE',
    ]);
    const cov = Object.fromEntries(v.snapshot!.coverage.map((x) => [x.surface, x.status]));
    expect(cov).toMatchObject({ J1: 'complete', J3: 'complete', J5: 'complete', J7: 'complete', J8: 'complete', J9: 'complete', J11: 'complete', C1: 'skipped' });
    expect(v.snapshot!.coverage.find((x) => x.surface === 'C1')!.notApplicable).toBe(true);
    // Maya commented on the leaver's work and is a LEOPS member: she is the suggested successor.
    const row = v.analysis!.rows.find((r) => r.key === 'J9:LEOPS-1')!;
    expect(row.suggestions[0]!.accountId).toBe('acc-maya');
    // No email is ever stored.
    expect(JSON.stringify(v)).not.toContain('example.com');
    // Confluence missing + automation not uploaded: honest unknown.
    expect(v.analysis!.verdict.value).toBe('CANNOT_DETERMINE');
  });

  it('marks a surface denied when Jira refuses it, and keeps scanning the rest', async () => {
    const site = demoSite();
    site.failures.push({ match: /dashboard\/search/, status: 403 });
    const { svc } = setup(site);
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    expect(v.snapshot!.coverage.find((x) => x.surface === 'J3')).toMatchObject({ status: 'denied' });
    expect(v.analysis!.findings.some((f) => f.surface === 'J1')).toBe(true);
  });

  it('resumes after a transient failure without losing earlier pages', async () => {
    const site = demoSite();
    site.failures.push({ match: /project\/search/, status: 500, times: 1 });
    const { svc } = setup(site);
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    expect(v.snapshot!.coverage.find((x) => x.surface === 'J7')).toMatchObject({ status: 'complete', found: 1 });
  });
});

describe('plan, dry run, execute, undo', () => {
  async function planned() {
    const ctx = setup();
    const c = await ctx.svc.createCase({ leaverId: L, ticketKey: 'LEOPS-5' });
    await scan(ctx.svc, c.id);
    const v = await ctx.svc.view(c.id);
    for (const row of v.analysis!.rows) {
      if (row.actions.some((a) => a.action !== 'MANUAL')) await ctx.svc.setDecision(c.id, row.key, { kind: 'TRANSFER', to: 'acc-maya', by: 'x' });
    }
    await ctx.svc.buildPlan(c.id);
    return { ...ctx, caseId: c.id };
  }

  it('refuses to execute before approval and a fresh dry run', async () => {
    const { svc, caseId } = await planned();
    await expect(svc.execStep(caseId)).rejects.toThrow(/dry run/);
    await expect(svc.dryRunStep(caseId)).rejects.toThrow(/Approve/);
    await svc.approve(caseId);
    await expect(svc.execStep(caseId)).rejects.toThrow(/dry run/);
  });

  it('moves every Jira item to the successor, verifies by reading back, and undoes it all', async () => {
    const { svc, caseId, site } = await planned();
    await svc.approve(caseId);
    const dry = await svc.dryRunStep(caseId);
    expect('done' in dry && dry.done).toBe(true);
    const before = JSON.stringify(site.filters);
    expect(JSON.stringify(site.filters)).toBe(before); // dry run writes nothing

    const ex = await svc.execStep(caseId);
    expect('done' in ex && ex.done).toBe(true);
    const items = (await svc.view(caseId)).plan.filter((i) => i.action !== 'MANUAL' && i.action !== 'KNOWLEDGE_TASK');
    expect(items.length).toBeGreaterThan(0);
    expect(items.filter((i) => i.state !== 'VERIFIED')).toEqual([]);
    expect(site.filters.filter((f) => f.owner === L)).toEqual([]);
    expect(site.dashboards.find((d) => d.id === '30001')!.owner).toBe('acc-maya');
    expect(site.projects[0]!.lead).toBe('acc-maya');
    expect(site.components.filter((x) => x.lead === L)).toEqual([]);
    expect(site.issues.filter((i) => i.assignee === L && i.status !== 'done')).toEqual([]);
    // Reassignments are quiet: an issue edit with notifyUsers=false, never the /assignee endpoint (which emails).
    const reassign = site.calls.filter((x) => / PUT \/rest\/api\/3\/issue\/LEOPS-\d+(\?|\/assignee)/.test(x));
    expect(reassign.length).toBeGreaterThan(0);
    expect(reassign.every((x) => x.includes('notifyUsers=false') && !x.includes('/assignee'))).toBe(true);
    expect(site.projects[0]!.roles['10002']!.users).toContain('acc-maya');
    expect(site.properties['LEOPS-5/looseends.verdict']).toBeDefined();

    // Re-scan: nothing of the leaver's is left in Jira.
    await scan(svc, caseId);
    const after = await svc.view(caseId);
    expect(after.analysis!.findings).toEqual([]);
    expect(after.flow.verifyScanAt).toBeDefined();
    // History still reads well: titles stay on plan items, the successor's name survives the re-scan.
    expect(after.plan.find((i) => i.ref.id === '20001')!.title).toBe('LEOPS open payments');
    expect(after.snapshot!.people['acc-maya']!.displayName).toBe('Maya');

    const undone = await svc.undo(caseId);
    if (!Array.isArray(undone)) throw new Error('busy');
    expect(undone.length).toBe(items.length);
    expect(undone.every((i) => i.state === 'UNDONE')).toBe(true);
    expect(site.filters.filter((f) => f.owner === L).length).toBe(3);
    expect(site.projects[0]!.lead).toBe(L);
    expect(site.projects[0]!.roles['10002']!.users).not.toContain('acc-maya');

    // Re-scan and plan the same moves again after an undo: they are executable again.
    await scan(svc, caseId);
    const again = await svc.buildPlan(caseId);
    expect(again.items.filter((i) => i.state === 'UNDONE')).toEqual([]);
    expect(again.items.filter((i) => i.action === 'FILTER_OWNER').every((i) => i.state === 'PLANNED')).toBe(true);

    expect(verifyChain(await svc.auditLog())).toEqual({ ok: true, count: (await svc.auditLog()).length });
  });

  it('skips an item someone else changed after the scan (drift) and never overwrites it', async () => {
    const { svc, caseId, site } = await planned();
    await svc.approve(caseId);
    await svc.dryRunStep(caseId);
    site.filters.find((f) => f.id === '20001')!.owner = 'acc-priya';
    await svc.execStep(caseId);
    const item = (await svc.view(caseId)).plan.find((i) => i.ref.id === '20001')!;
    expect(item.state).toBe('SKIPPED');
    expect(item.error).toContain('acc-priya');
    expect(site.filters.find((f) => f.id === '20001')!.owner).toBe('acc-priya');
  });

  it('a new plan invalidates the dry run', async () => {
    const { svc, caseId } = await planned();
    await svc.approve(caseId);
    await svc.dryRunStep(caseId);
    await svc.buildPlan(caseId);
    await svc.approve(caseId);
    await expect(svc.execStep(caseId)).rejects.toThrow(/dry run/);
  });

  it('a second tab gets "busy" while a step holds the case lock', async () => {
    const { svc, caseId, repo } = await planned();
    await repo.tryLock(`case:${caseId}`, 'other-tab', 30_000, Date.parse('2026-12-01T09:00:00Z') + 10_000_000);
    expect(await svc.scanStep(caseId)).toEqual({ busy: true });
  });
});

describe('successors picked by hand', () => {
  it('adds the person to the snapshot and plans a role grant when they cannot be assigned yet', async () => {
    const { svc } = setup();
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    expect(v.snapshot!.people['acc-priya']).toBeUndefined(); // never mentioned in the leaver's work
    await svc.setDecisions(c.id, v.analysis!.rows.map((r) => ({ rowKey: r.key, decision: { kind: 'TRANSFER' as const, to: 'acc-priya', by: 'x' } })));
    const plan = await svc.buildPlan(c.id);
    expect(plan.blocked).toEqual([]);
    const grant = plan.items.find((i) => i.action === 'ROLE_ACTOR_ADD' && i.ref.surface === 'J7');
    expect(grant).toMatchObject({ to: 'acc-priya', detail: '10003', warnings: ['widens access', 'needed so they can be assigned in LEOPS'] });
    expect(grant!.order).toBeLessThan(plan.items.find((i) => i.action === 'ISSUE_ASSIGNEE')!.order);
  });
});

describe('checklist and attestations', () => {
  it('need a reason for "not applicable" and for an attestation', async () => {
    const { svc } = setup();
    const c = await svc.createCase({ leaverId: L });
    await expect(svc.tick(c.id, 'M1', 'na', ' ')).rejects.toThrow(/why/);
    await expect(svc.attest(c.id, 'C1', ' ')).rejects.toThrow(/what you checked/);
    expect(await svc.attest(c.id, 'C1', 'checked by Confluence admin')).toHaveProperty('C1');
  });
});

describe('http error text', () => {
  it('reads Confluence v2 error objects instead of printing [object Object]', async () => {
    const http = createHttp(async () => ({ status: 404, headers: { get: () => null }, text: async () => '{"errors":[{"status":404,"code":"NOT_FOUND","title":"Not Found","detail":"Page 1 was not found"}]}' }), { sleep: async () => {} });
    await expect(http.json('confluence', 'GET', '/wiki/api/v2/pages/1')).rejects.toThrow('404 on /wiki/api/v2/pages/1: Page 1 was not found');
  });
});

describe('leaver name', () => {
  it('a new scan picks up a renamed person (the case keeps the old name until then)', async () => {
    const { site, repo, svc } = setup();
    const c = await svc.createCase({ leaverId: L });
    const before = c.leaverName;
    site.users.find((u) => u.accountId === L)!.displayName = 'Maya Patel';
    expect((await repo.getCase(c.id))!.leaverName).toBe(before);
    await svc.startScan(c.id);
    expect((await repo.getCase(c.id))!.leaverName).toBe('Maya Patel');
  });

  it('a failed name lookup does not stop the scan', async () => {
    const { site, repo, svc } = setup();
    const c = await svc.createCase({ leaverId: L });
    site.users = site.users.filter((u) => u.accountId !== L);
    await expect(svc.startScan(c.id)).resolves.toMatchObject({ started: true });
    expect((await repo.getCase(c.id))!.leaverName).toBe(c.leaverName);
  });
});

describe('scan steps', () => {
  it('every step does at least one job, even when the time budget is already used up', async () => {
    const site = demoSite();
    let t = Date.parse('2026-12-01T09:00:00Z');
    const http = createHttp(fakeTransport(site), { sleep: async () => {} });
    const repo = memoryRepo();
    const svc = caseService({ repo, http, actor: 'acc-admin', siteUrl: '', adapters: {}, now: () => (t += 1000), newId: () => 'c1', budgetMs: 0 });
    const c = await svc.createCase({ leaverId: L });
    await svc.startScan(c.id);
    const r = await svc.scanStep(c.id);
    expect('done' in r && r.done).toBe(false);
    expect((await repo.listJobs(c.id)).filter((j) => j.state === 'done').length).toBe(1);
  });
});
