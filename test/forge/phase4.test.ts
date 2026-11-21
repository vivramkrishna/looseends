import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAutomationExport } from '../../src/engine/automation/parse';
import { jiraAdapters } from '../../src/forge/executor/jira';
import { dueBefore } from '../../src/forge/executor/tasks';
import { createHttp } from '../../src/forge/http';
import { caseService, sanitizeScan, type VerdictProperty } from '../../src/forge/service';
import { demoSite, type FakeSite, fakeTransport } from './fake-jira';
import { memoryRepo } from './memory-repo';

const L = 'acc-leaver';

function site(): FakeSite {
  const s = demoSite();
  s.fields = [
    { id: 'customfield_10050', name: 'Escalation contact', custom: 'com.atlassian.jira.plugin.system.customfieldtypes:userpicker', multi: false },
    { id: 'customfield_10051', name: 'Reviewers', custom: 'com.atlassian.jira.plugin.system.customfieldtypes:multiuserpicker', multi: true },
    { id: 'customfield_10052', name: 'Story points', custom: 'com.atlassian.jira.plugin.system.customfieldtypes:float', multi: false },
  ];
  s.issues.push(
    { key: 'LEOPS-20', summary: 'Vendor escalation', project: 'LEOPS', assignee: 'acc-priya', status: 'new', priority: 'High', components: [], comments: [], userFields: { customfield_10050: [L], customfield_10051: [L, 'acc-priya'] } },
    { key: 'LEOPS-21', summary: 'Access request', project: 'LEOPS', assignee: 'acc-priya', status: 'new', priority: 'Medium', components: [], comments: [], approvers: [L] },
  );
  s.filters.push({ id: '20009', name: 'Priya: things Lee handles', owner: 'acc-priya', jql: `assignee = "${L}"`, shares: [] });
  s.schemes = [
    { id: 1, name: 'Default', grants: [{ permission: 'BROWSE_PROJECTS', type: 'projectRole', value: '10002' }, { permission: 'ADMINISTER_PROJECTS', type: 'user', value: L }] },
  ];
  return s;
}

function setup(s = site()) {
  let t = Date.parse('2026-12-01T09:00:00Z');
  let n = 0;
  const http = createHttp(fakeTransport(s), { sleep: async () => {} });
  const repo = memoryRepo();
  const svc = caseService({ repo, http, actor: 'acc-admin', siteUrl: 'https://fake.atlassian.net', adapters: jiraAdapters(http), now: () => (t += 1000), newId: () => `id-${++n}`, budgetMs: 60_000 });
  return { s, svc, repo };
}

async function scan(svc: ReturnType<typeof setup>['svc'], caseId: string) {
  await svc.startScan(caseId);
  for (let i = 0; i < 80; i++) { const r = await svc.scanStep(caseId); if ('done' in r && r.done) return; }
  throw new Error('scan did not finish');
}
async function execute(svc: ReturnType<typeof setup>['svc'], caseId: string) {
  for (let i = 0; i < 20; i++) { const r = await svc.execStep(caseId); if ('done' in r && r.done) return; }
  throw new Error('execute did not finish');
}

const sampleScan = (accountId = L) => sanitizeScan(parseAutomationExport(
  readFileSync(new URL('../../static/samples/automation-sample.json', import.meta.url), 'utf8').replaceAll('{{LEAVER_ACCOUNT_ID}}', accountId),
  L, { source: 'DEMO', uploadedAt: '2026-12-01T09:00:00Z' }));

describe('Phase 4 collectors', () => {
  it('finds user fields (J10), pending approvals (J14), others\' JQL naming the person (J13) and sole permission grants (J12)', async () => {
    const { svc } = setup();
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    const keys = v.analysis!.findings.filter((f) => ['J10', 'J12', 'J13', 'J14'].includes(f.surface)).map((f) => `${f.surface}:${f.ref.id}:${f.mode}`).sort();
    expect(keys).toEqual(['J10:LEOPS-20:STALE', 'J12:1:ADMINISTER_PROJECTS:LOCKS', 'J13:20009:STALE', 'J14:LEOPS-21:BREAKS']);
    for (const s of ['J10', 'J12', 'J13', 'J14'] as const) expect(v.snapshot!.coverage.find((x) => x.surface === s)?.status, s).toBe('complete');
    // J13 adds other people's filters; boards still only follow the leaver's own filters.
    expect(v.analysis!.findings.some((f) => f.surface === 'J5' && f.ref.id === '2')).toBe(false);
  });

  it('J14 is "not on this site" when approvals JQL is refused (no JSM)', async () => {
    const s = site();
    s.noJsm = true;
    const { svc } = setup(s);
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const cov = (await svc.view(c.id)).snapshot!.coverage.find((x) => x.surface === 'J14')!;
    expect(cov).toMatchObject({ status: 'skipped', notApplicable: true });
    expect(cov.reason).toMatch(/approver/);
  });
});

describe('user field and walkthrough task writes', () => {
  it('replaces the person in single and multi user fields without notifying, and undoes it', async () => {
    const { s, svc } = setup();
    const c = await svc.createCase({ leaverId: L, lastDay: '2026-12-07' });
    await scan(svc, c.id);
    await svc.setDecision(c.id, 'J9:LEOPS-20', { kind: 'TRANSFER', to: 'acc-maya', by: 'x' });
    await svc.buildPlan(c.id);
    await svc.approve(c.id);
    await svc.dryRunStep(c.id);
    await execute(svc, c.id);
    const items = (await svc.view(c.id)).plan.filter((i) => i.action === 'USER_FIELD');
    expect(items.map((i) => `${i.detail}:${i.state}`).sort()).toEqual(['customfield_10050:VERIFIED', 'customfield_10051:VERIFIED']);
    const issue = s.issues.find((i) => i.key === 'LEOPS-20')!;
    expect(issue.userFields).toEqual({ customfield_10050: ['acc-maya'], customfield_10051: ['acc-priya', 'acc-maya'] });
    expect(s.calls.filter((x) => x.startsWith('user PUT /rest/api/3/issue/LEOPS-20')).every((x) => x.includes('notifyUsers=false'))).toBe(true);
    const undone = await svc.undo(c.id, items[0]!.id);
    if (!Array.isArray(undone)) throw new Error('busy');
    expect(undone[0]!.state).toBe('UNDONE');
  });

  it('creates a walkthrough task for the leaver, due one business day before the last day', async () => {
    const { s, svc } = setup();
    const c = await svc.createCase({ leaverId: L, lastDay: '2026-12-07', ticketKey: 'LEOPS-5' }); // Monday
    await scan(svc, c.id);
    await svc.setDecision(c.id, 'J9:LEOPS-2', { kind: 'WALKTHROUGH', to: 'acc-maya', by: 'x' });
    await svc.buildPlan(c.id);
    await svc.approve(c.id);
    await svc.dryRunStep(c.id);
    await execute(svc, c.id);
    // Confidential until Announce: the task waits, nothing is created.
    let item = (await svc.view(c.id)).plan.find((i) => i.action === 'KNOWLEDGE_TASK' && i.ref.id === 'LEOPS-2')!;
    expect(item).toMatchObject({ state: 'FAILED', error: expect.stringMatching(/Announce/) });
    expect(s.issues.some((i) => (i.labels ?? []).includes('looseends-walkthrough'))).toBe(false);
    await svc.announce(c.id);
    await svc.retryFailed(c.id);
    await execute(svc, c.id);
    item = (await svc.view(c.id)).plan.find((i) => i.action === 'KNOWLEDGE_TASK' && i.ref.id === 'LEOPS-2')!;
    expect(item.state).toBe('VERIFIED');
    const task = s.issues.find((i) => i.key === (item.after as { key: string }).key)!;
    expect(task).toMatchObject({ project: 'LEOPS', assignee: L, labels: ['looseends-walkthrough'], duedate: '2026-12-04' });
    expect(task.summary).toBe('Walk Maya through "LEOPS-2 Rotate keys" (15 min)');
    expect(dueBefore('2026-12-08')).toBe('2026-12-07');
  });
});

describe('automation upload, gate property and ticket panel', () => {
  it('the sample export yields 4 findings; a fixed re-export resolves them; the gate property follows', async () => {
    const { s, svc } = setup();
    const c = await svc.createCase({ leaverId: L, ticketKey: 'LEOPS-5' });
    await scan(svc, c.id);
    let prop = s.properties['LEOPS-5/looseends.verdict'] as VerdictProperty;
    expect(prop).toMatchObject({ verdict: 'CANNOT_DETERMINE', caseId: c.id, name: 'Lee Leaver' });

    await svc.setAutomation(c.id, sampleScan());
    let v = await svc.view(c.id);
    expect(v.analysis!.findings.filter((f) => f.surface === 'J15').map((f) => `${f.ref.id}:${f.mode}`)).toEqual(['910001:BREAKS', '910002:BREAKS', '910003:MISROUTES', '910004:STALE']);
    expect(v.automation!.source).toBe('DEMO');
    prop = s.properties['LEOPS-5/looseends.verdict'] as VerdictProperty;
    expect(prop.open).toBeGreaterThan(0);

    await svc.setAutomation(c.id, sampleScan('557058:00000000-0000-4000-8000-000000000002'));
    v = await svc.view(c.id);
    expect(v.analysis!.findings.filter((f) => f.surface === 'J15')).toEqual([]);
    expect(v.automationCompare).toMatchObject({ remaining: [] });
    expect(v.automationCompare!.resolved).toHaveLength(4);

    await svc.overrideGate(c.id, 'legal hold: account must stay');
    prop = s.properties['LEOPS-5/looseends.verdict'] as VerdictProperty;
    expect(prop.override).toMatchObject({ by: 'acc-admin', reason: 'legal hold: account must stay' });
    await expect(svc.overrideGate(c.id, '  ')).rejects.toThrow(/why/);

    await expect(svc.postSummary(c.id)).rejects.toThrow(/confidential/);
    await svc.announce(c.id);
    expect((await svc.view(c.id)).announced).toBe(true);
    const panel = await svc.caseForTicket('LEOPS-5');
    expect(panel!.case.id).toBe(c.id);
    expect(await svc.caseForTicket('LEOPS-1')).toBeUndefined();
    await svc.postSummary(c.id);
    expect(s.comments![0]!.key).toBe('LEOPS-5');
  });

  it('never trusts the browser\'s scan: unknown kinds, oversized fields and empty rules are dropped', () => {
    const dirty = { source: 'EXPORT', uploadedAt: 'x', ruleCount: 2, warnings: [], rules: [
      { ruleId: '1', name: 'n'.repeat(1000), state: 'ENABLED', scope: 'global', hits: [{ path: 'actor.value', kind: 'actor' }, { path: 'x', kind: 'evil' }] },
      { ruleId: '2', name: 'empty', state: 'WEIRD', scope: '', hits: [] },
    ] } as unknown as Parameters<typeof sanitizeScan>[0];
    const clean = sanitizeScan(dirty);
    expect(clean.rules).toHaveLength(1);
    expect(clean.rules[0]!.name).toHaveLength(255);
    expect(clean.rules[0]!.hits).toEqual([{ path: 'actor.value', kind: 'actor' }]);
  });
});

describe('permission grant (J12, P2 AUTO)', () => {
  it('grants the successor the same scheme permission, reads it back, and undo removes only that grant', async () => {
    const { s, svc } = setup();
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const row = 'J12:1:ADMINISTER_PROJECTS';
    await svc.setDecision(c.id, row, { kind: 'TRANSFER', to: 'acc-maya', by: 'x' });
    const plan = await svc.buildPlan(c.id);
    const item = plan.items.find((i) => i.action === 'PERMISSION_GRANT_ADD')!;
    expect(item.warnings).toContain('widens access');
    await svc.approve(c.id);
    await svc.dryRunStep(c.id);
    await execute(svc, c.id);
    const done = (await svc.view(c.id)).plan.find((i) => i.id === item.id)!;
    expect(done.state).toBe('VERIFIED');
    const grants = () => s.schemes![0]!.grants.filter((g) => g.permission === 'ADMINISTER_PROJECTS').map((g) => g.value).sort();
    expect(grants()).toEqual(['acc-leaver', 'acc-maya']);
    await svc.undo(c.id, item.id);
    expect(grants()).toEqual(['acc-leaver']);
  });
});

describe('notification and security schemes (J16)', () => {
  it('flags events that email the leaver by name, and security levels only they hold as dark', async () => {
    const s = site();
    s.notificationSchemes = [{ id: 7, name: 'Ops notifications', events: { 'Issue Created': [L], 'Issue Resolved': ['acc-priya'] } }];
    s.securityMembers = [
      { level: '100', scheme: '1', type: 'user', value: L },
      { level: '101', scheme: '1', type: 'user', value: L }, { level: '101', scheme: '1', type: 'group', value: 'hr' },
      { level: '102', scheme: '1', type: 'user', value: 'acc-priya' },
    ];
    const { svc } = setup(s);
    const c = await svc.createCase({ leaverId: L });
    await scan(svc, c.id);
    const v = await svc.view(c.id);
    const j16 = v.analysis!.findings.filter((f) => f.surface === 'J16').map((f) => `${f.ref.id}:${f.mode}`).sort();
    expect(j16).toEqual(['isl:100:DARK', 'isl:101:STALE', 'ns:7:1:STALE']);
    expect(v.analysis!.findings.find((f) => f.ref.id === 'isl:100')!.title).toContain('Level 100');
    expect(v.snapshot!.coverage.find((x) => x.surface === 'J16')).toMatchObject({ status: 'complete', found: 3 });
  });
});
