import { describe, expect, it } from 'vitest';
import { confluenceAdapters } from '../../src/forge/executor/confluence';
import { jiraAdapters } from '../../src/forge/executor/jira';
import { createHttp } from '../../src/forge/http';
import { caseService } from '../../src/forge/service';
import { graphClient, type GraphTransport } from '../../src/forge/twg/client';
import { demoSite, fakeGraph, type FakeSite, withConfluence } from './fake-jira';
import { memoryRepo } from './memory-repo';

const L = 'acc-leaver';

function setup(opts: { actor?: string; graph?: GraphTransport; site?: FakeSite } = {}) {
  const actor = opts.actor ?? 'acc-admin';
  const site = opts.site ?? withConfluence(demoSite(), actor);
  let t = Date.parse('2026-12-01T09:00:00Z');
  let n = 0;
  const http = createHttp(fakeTransportFor(site), { sleep: async () => {} });
  const repo = memoryRepo();
  const svc = caseService({
    repo, http, actor, siteUrl: 'https://fake.atlassian.net',
    adapters: { ...jiraAdapters(http), ...confluenceAdapters(http, actor) },
    ...(opts.graph ? { graph: graphClient(opts.graph, { sleep: async () => {} }) } : {}),
    now: () => (t += 1000), newId: () => `id-${++n}`, budgetMs: 60_000,
  });
  return { site, svc, repo };
}

// imported lazily to keep the helper list short above
import { fakeTransport as fakeTransportFor } from './fake-jira';

async function execute(svc: ReturnType<typeof setup>['svc'], caseId: string) {
  for (let i = 0; i < 20; i++) {
    const r = await svc.execStep(caseId);
    if ('done' in r && r.done) return;
  }
  throw new Error('execute did not finish');
}

async function scan(svc: ReturnType<typeof setup>['svc'], caseId: string) {
  await svc.startScan(caseId);
  for (let i = 0; i < 80; i++) {
    const r = await svc.scanStep(caseId);
    if ('done' in r && r.done) return r;
  }
  throw new Error('scan did not finish');
}

const keysOf = (v: Awaited<ReturnType<ReturnType<typeof setup>['svc']['view']>>) =>
  v.analysis!.findings.filter((f) => f.ref.product === 'confluence').map((f) => `${f.surface}:${f.ref.id}:${f.mode}`).sort();

describe('Confluence scan (demo layout, judge = leaver)', () => {
  it('finds owners, locks, dark pages, sole authors, the sole space admin, tasks and mentions', async () => {
    const { svc } = setup({ actor: L, graph: fakeGraph({ pages: [['107', 'acc-maya']], teams: [['ari:team/1', 'acc-priya'], ['ari:team/1', L]] }) });
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    // Keys are rule:object:mode. "On-call rota" is runbook-like by its title, so its sole author counts (C6).
    expect(keysOf(v)).toEqual([
      'C1:101:ORPHANS', 'C1:102:ORPHANS', 'C1:103:ORPHANS', 'C1:104:ORPHANS', 'C1:105:ORPHANS', 'C1:106:ORPHANS', 'C1:107:ORPHANS',
      'C2:102:LOCKS', 'C2:103:LOCKS', 'C3:103:DARK',
      'C4:LEDEMO:LOCKS',
      'C6:101:KNOWLEDGE', 'C6:102:KNOWLEDGE', 'C6:104:KNOWLEDGE',
      'C7:5001:STALE', 'C8:201:STALE',
    ]);
    // The rule that fired is kept per finding (C2/C3/C6/C8 on page objects).
    expect(v.analysis!.findings.filter((f) => f.ref.id === '102').map((f) => f.surface).sort()).toEqual(['C1', 'C2', 'C6']);
    expect(v.analysis!.findings.find((f) => f.ref.id === '201')!.surface).toBe('C8');
    // Graph evidence: the co-author found by the graph is on the page, with a GRAPH source chip.
    const handbook = v.analysis!.findings.find((f) => f.ref.id === '107')!;
    expect(handbook.sources).toEqual(['REST', 'GRAPH']);
    expect(v.graph).toEqual({ ok: true });
    expect(v.snapshot!.coverage.find((x) => x.surface === 'X1')).toMatchObject({ status: 'complete', found: 1, source: 'GRAPH' });
    // Same team (graph) shows up as successor evidence for Priya.
    const reasons = v.analysis!.rows.flatMap((r) => r.suggestions).filter((s) => s.accountId === 'acc-priya').flatMap((s) => s.reasons.map((x) => x.code));
    expect(reasons).toContain('S_SAME_TEAM');
    // Maya co-authored the handbook: she leads the suggestions for it.
    expect(v.analysis!.rows.find((r) => r.key === 'C1:107')!.suggestions[0]!.accountId).toBe('acc-maya');
    for (const s of ['C1', 'C2', 'C3', 'C4', 'C6', 'C7', 'C8'] as const) expect(v.snapshot!.coverage.find((x) => x.surface === s)?.status, s).toBe('complete');
  });

  it('keeps working without the graph and says so', async () => {
    const { svc } = setup({ actor: L, graph: fakeGraph({}, 'not authorized: scope missing') });
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    expect(v.graph?.ok).toBe(false);
    expect(v.snapshot!.coverage.find((x) => x.surface === 'X1')).toMatchObject({ status: 'skipped' });
    expect(v.snapshot!.coverage.find((x) => x.surface === 'X1')!.reason).toMatch(/Graph unavailable/);
    expect(keysOf(v)).toContain('C1:101:ORPHANS');
  });

  it('an admin scanning someone else cannot see pages only that person can view, and says so', async () => {
    const { svc } = setup({ actor: 'acc-admin' });
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    expect(keysOf(v).some((k) => k.startsWith('C1:103'))).toBe(false);
    expect(v.snapshot!.coverage.find((x) => x.surface === 'C3')!.reason).toMatch(/may be incomplete/);
  });
});

describe('Confluence writes', () => {
  async function planned(actor = 'acc-admin') {
    const ctx = setup({ actor });
    const c = await ctx.svc.createCase({ leaverId: L });
    await scan(ctx.svc, c.id);
    const v = await ctx.svc.view(c.id);
    await ctx.svc.setDecisions(c.id, v.analysis!.rows.filter((r) => r.actions.length > 0).map((r) => ({ rowKey: r.key, decision: { kind: 'TRANSFER' as const, to: 'acc-maya', by: 'x' } })));
    await ctx.svc.buildPlan(c.id);
    await ctx.svc.approve(c.id);
    await ctx.svc.dryRunStep(c.id);
    return { ...ctx, caseId: c.id };
  }

  it('moves page owners without touching the body, and unlocks a locked page keeping the admin in', async () => {
    const { svc, caseId, site } = await planned();
    const before = site.wiki!.pages.find((p) => p.id === '101')!.body;
    await execute(svc, caseId);
    const plan = (await svc.view(caseId)).plan;
    const owner = plan.find((i) => i.action === 'PAGE_OWNER' && i.ref.id === '101')!;
    expect(owner.state).toBe('VERIFIED');
    const runbook = site.wiki!.pages.find((p) => p.id === '101')!;
    expect(runbook).toMatchObject({ ownerId: 'acc-maya', version: 2, body: before });
    const unlock = plan.find((i) => i.action === 'PAGE_RESTRICTION_ADD' && i.ref.id === '102')!;
    expect(unlock).toMatchObject({ state: 'VERIFIED', detail: 'update' });
    expect(unlock.warnings).toContain('also adds you: Confluence keeps the person who changes a restriction in it');
    expect(site.wiki!.pages.find((p) => p.id === '102')!.update.sort()).toEqual(['acc-admin', 'acc-leaver', 'acc-maya']);
    expect(site.wiki!.pages.find((p) => p.id === '102')!.read).toEqual([]); // the other operation is untouched

    const undone = await svc.undo(caseId, unlock.id);
    if (!Array.isArray(undone)) throw new Error('busy');
    expect(undone[0]!.state).toBe('UNDONE');
    expect(site.wiki!.pages.find((p) => p.id === '102')!.update.sort()).toEqual(['acc-admin', 'acc-leaver']); // the caller can't remove itself
  });

  it('space admin is an assist step: Execute only verifies what the admin did by hand', async () => {
    const { svc, caseId, site } = await planned();
    await execute(svc, caseId);
    let item = (await svc.view(caseId)).plan.find((i) => i.action === 'SPACE_ADMIN_ADD')!;
    expect(item.state).toBe('FAILED');
    expect(item.error).toMatch(/Not done yet/);
    site.wiki!.spaces.find((s) => s.key === 'LEDEMO')!.admins.push('acc-maya'); // the admin does it in Confluence
    expect(await svc.retryFailed(caseId)).toBeGreaterThan(0);
    await execute(svc, caseId);
    item = (await svc.view(caseId)).plan.find((i) => i.action === 'SPACE_ADMIN_ADD')!;
    expect(item.state).toBe('VERIFIED');
  });
});

describe('whiteboards and databases (C9)', () => {
  it('reports the ones the leaver owns, skips others\' and notes the ones it could not read', async () => {
    const site = withConfluence(demoSite(), 'acc-admin');
    site.wiki!.boards = [
      { id: '7001', type: 'whiteboard', title: 'Payments architecture', ownerId: L, contributors: [L] },
      { id: '7002', type: 'database', title: 'Vendor tracker', ownerId: L, contributors: [L, 'acc-maya'] },
      { id: '7003', type: 'whiteboard', title: 'Maya retro', ownerId: 'acc-maya', contributors: [L, 'acc-maya'] },
      { id: '7004', type: 'whiteboard', title: 'Secret', ownerId: L, contributors: [L], restricted: true },
    ];
    const { svc } = setup({ site });
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    expect(v.analysis!.findings.filter((f) => f.surface === 'C9').map((f) => `${f.ref.id}:${f.mode}`).sort()).toEqual(['7001:ORPHANS', '7002:ORPHANS']);
    expect(v.snapshot!.coverage.find((x) => x.surface === 'C9')).toMatchObject({ status: 'partial', found: 2 });
  });
});
