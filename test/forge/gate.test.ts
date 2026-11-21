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

  it('lets READY through, and an override with a reason', () => {
    expect(gateDecision({ verdict: 'READY' })).toEqual({ result: true });
    expect(gateDecision({ verdict: 'CANNOT_DETERMINE', override: { by: 'a', at: 't', reason: 'legal hold' } })).toEqual({ result: true });
  });
});
