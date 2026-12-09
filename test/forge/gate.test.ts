import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/api', () => ({ default: {}, route: () => '' }));
const { gateDecision } = await import('../../src/forge/validator');

describe('deactivation gate (§16.4)', () => {
  it('blocks when no case is linked', () => {
    expect(gateDecision(undefined)).toMatchObject({ result: false, errorMessage: expect.stringMatching(/no offboarding case/) });
  });

  it('blocks NOT_READY with the open and unchecked counts and the person', () => {
    expect(gateDecision({ verdict: 'NOT_READY', name: 'Maya', open: 4, unchecked: 1 })).toEqual({
      result: false,
      errorMessage: 'Loose Ends: not ready to deactivate Maya: 4 item(s) still break, lock, go dark or misroute, 1 check(s) not done. Open the Loose Ends panel on this ticket.',
    });
  });

  it('names open checklist items when they are all that is left', () => {
    expect(gateDecision({ verdict: 'NOT_READY', name: 'Maya', open: 0, unchecked: 0, checklist: 3 })).toMatchObject({
      result: false, errorMessage: expect.stringContaining('3 checklist item(s) not ticked'),
    });
  });

  it('lets READY through, and an override with a reason', () => {
    expect(gateDecision({ verdict: 'READY' })).toEqual({ result: true });
    expect(gateDecision({ verdict: 'CANNOT_DETERMINE', override: { by: 'a', at: 't', reason: 'legal hold' } })).toEqual({ result: true });
  });
});

describe('workflow condition expression', () => {
  it('reads the same property key and rule as the validator', async () => {
    const { readFileSync } = await import('node:fs');
    const { VERDICT_PROPERTY_KEY } = await import('../../src/shared/brand');
    const manifest = readFileSync(new URL('../../manifest.yml', import.meta.url), 'utf8');
    const expr = /looseends-ready-condition[\s\S]*?expression: "(.*)"/.exec(manifest)![1]!;
    expect(expr).toContain(`issue.properties['${VERDICT_PROPERTY_KEY}']`);
    expect(expr).toContain(".verdict == 'READY'");
    expect(expr).toContain('.override != null');
  });
});

describe('gate trusts the app\'s own storage, not the issue property', () => {
  const caseRow = (over: Record<string, unknown> = {}) => ({
    id: 'c1', leaverId: 'L', leaverName: 'Maya', createdBy: 'a', createdAt: 't', ticketKey: 'HR-9', step: 'verdict', verdict: 'NOT_READY', isDemo: false, ...over,
  });
  const setup = async (row?: ReturnType<typeof caseRow>, override?: unknown) => {
    const { memoryRepo } = await import('./memory-repo');
    const { trustedGate } = await import('../../src/forge/validator');
    const repo = memoryRepo();
    if (row) await repo.insertCase(row as never);
    if (override) await repo.setKv('override:c1', override);
    return (prop: Record<string, unknown> | undefined, key = 'HR-9') => trustedGate(prop as never, key, repo);
  };

  it('a hand-written READY property does not open the gate when the stored verdict is NOT_READY', async () => {
    const gate = await setup(caseRow());
    expect((await gate({ verdict: 'READY', caseId: 'c1' })).result).toBe(false);
  });

  it('a hand-written override does not open the gate unless the app stored that override', async () => {
    const gate = await setup(caseRow());
    expect((await gate({ verdict: 'NOT_READY', caseId: 'c1', override: { by: 'x', at: 't', reason: 'trust me' } })).result).toBe(false);
    const audited = await setup(caseRow(), { by: 'admin', at: 't', reason: 'legal hold' });
    expect((await audited({ verdict: 'NOT_READY', caseId: 'c1' })).result).toBe(true);
  });

  it('blocks a property that points at an unknown case or at another ticket\'s case', async () => {
    const gate = await setup(caseRow({ verdict: 'READY' }));
    expect(await gate({ verdict: 'READY', caseId: 'nope' })).toMatchObject({ result: false, errorMessage: expect.stringMatching(/doesn't match/) });
    expect((await gate({ verdict: 'READY', caseId: 'c1' }, 'HR-10')).result).toBe(false);
  });

  it('opens for a READY case stored by the app, and keeps the counts from the property in the message', async () => {
    expect((await (await setup(caseRow({ verdict: 'READY' })))({ verdict: 'READY', caseId: 'c1' })).result).toBe(true);
    const blocked = await (await setup(caseRow()))({ verdict: 'NOT_READY', caseId: 'c1', name: 'Maya', open: 4, unchecked: 0 });
    expect(blocked).toMatchObject({ result: false, errorMessage: expect.stringContaining('4 item(s) still break') });
  });
});
