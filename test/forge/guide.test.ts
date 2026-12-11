import { describe, expect, it } from 'vitest';
import { guideComplete, judgeGuide, rovoPrompt } from '../../src/forge/guide';

const base = { seedComplete: false, demoScanned: false };
const states = (f: Parameters<typeof judgeGuide>[0]) => judgeGuide(f).map((s) => `${s.key}:${s.state}`);

describe('judge guide', () => {
  it('fresh install: load the demo is next, the rest wait', () => {
    expect(states(base)).toEqual(['demo:next', 'case:todo', 'gate:todo', 'rovo:todo', 'check:todo']);
  });

  it('demo loaded and scanned: the gate is next and names the ticket and the person', () => {
    const g = judgeGuide({ seedComplete: true, demoScanned: true, leaverName: 'Maya Patel', ticketKey: 'LEOPS-9' });
    expect(g.map((s) => s.state)).toEqual(['done', 'done', 'next', 'todo', 'todo']);
    expect(g[2]!.title).toContain('LEOPS-9');
    expect(g[2]!.detail).toContain('Maya Patel');
  });

  it('a blocked transition marks the gate done; an allowed one does not', () => {
    const f = { seedComplete: true, demoScanned: true, ticketKey: 'LEOPS-9' };
    expect(judgeGuide({ ...f, gate: { at: '2026-12-09T10:00:00Z', key: 'LEOPS-9', blocked: true } })[2]!.state).toBe('done');
    expect(judgeGuide({ ...f, gate: { at: '2026-12-09T10:00:00Z', key: 'LEOPS-9', blocked: false } })[2]!.state).toBe('next');
  });

  it('steps can be done out of order; "next" is the first one not done', () => {
    expect(states({ ...base, seedComplete: true, demoScanned: true, check: { at: 'x', found: 30, expected: 30 } }))
      .toEqual(['demo:done', 'case:done', 'gate:next', 'rovo:todo', 'check:done']);
  });

  it('the live check is done only when every expected object was found or moved', () => {
    const f = { seedComplete: true, demoScanned: true, gate: { at: 'x', key: 'LEOPS-9', blocked: true }, rovo: { at: 'x' } };
    expect(judgeGuide({ ...f, check: { at: 'x', found: 23, expected: 24 } })[4]!.state).toBe('next');
    expect(judgeGuide({ ...f, check: { at: 'x', found: 23, expected: 24 } })[4]!.detail).toContain('23 of 24');
    expect(judgeGuide({ ...f, check: { at: 'x', found: 24, expected: 24 } })[4]!.state).toBe('done');
  });

  it('the Rovo prompt names the person', () => {
    expect(rovoPrompt('Maya Patel')).toBe('Is Maya Patel ready to be deactivated? What would break?');
    expect(rovoPrompt(undefined)).toBe('Is the demo leaver ready to be deactivated? What would break?');
  });

  it('the Rovo step is optional: it is never "next" and does not hold back "complete"', () => {
    const f = { seedComplete: true, demoScanned: true, gate: { at: 'x', key: 'LEOPS-9', blocked: true } };
    expect(states(f)).toEqual(['demo:done', 'case:done', 'gate:done', 'rovo:todo', 'check:next']);
    const g = judgeGuide({ ...f, check: { at: 'x', found: 30, expected: 30 } });
    expect(g.find((x) => x.key === 'rovo')!.optional).toBe(true);
    expect(guideComplete(g)).toBe(true);
    expect(guideComplete(judgeGuide(f))).toBe(false);
  });
  it('step 3 offers to add the gate until it is on the workflow, then says it is there', () => {
    const f = { seedComplete: true, demoScanned: true, leaverName: 'Maya Patel', ticketKey: 'LEOPS-9' };
    expect(judgeGuide(f)[2]!.detail).toMatch(/Add the gate for me/);
    const on = judgeGuide({ ...f, gateOnWorkflow: { at: 'x', workflow: 'LEOPS workflow' } })[2]!.detail;
    expect(on).toMatch(/gate is on "LEOPS workflow"/);
    expect(on).not.toMatch(/Add the gate for me/);
  });
});
