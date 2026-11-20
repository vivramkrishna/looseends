import { describe, expect, it } from 'vitest';
import { analyse, tierOf } from '../../src/engine';
import { L, obj, person, ref, snap } from '../helpers';

const leo = person('acc-leo', 'Leo');
const codes = (reasons: { code: string; points?: number }[]) => reasons.map((r) => `${r.code}:${r.points}`);

describe('severity (§9.5)', () => {
  it('tiers', () => {
    expect([tierOf(70), tierOf(69), tierOf(45), tierOf(44), tierOf(25), tierOf(24)]).toEqual(['critical', 'high', 'high', 'medium', 'medium', 'low']);
  });

  it('filter reach: broad share, user shares (capped), used-by (capped), deletion risk', () => {
    const users = ['a', 'b', 'c', 'd'].map((x) => ({ type: 'user' as const, id: x }));
    const s = snap([
      obj('J1', 'f', { ownerId: L, shares: [{ type: 'authenticated' }, ...users], usedBy: [ref('J5', 'b1'), ref('J5', 'b2'), ref('J5', 'b3'), ref('J5', 'b4')] }),
    ]);
    const f = analyse(s).findings[0]!;
    expect(codes(f.reasons)).toEqual(['R_OWNED_FILTER:15', 'R_DELETED_WITH_USER:5', 'R_SHARED_ALL:15', 'R_SHARED_USERS:6', 'R_USED_BY:15']);
    expect(f.severity).toBe(56);
    expect(f.tier).toBe('high');
  });

  it('edit-locked runbook page: base + runbook + sole', () => {
    const s = snap([obj('C1', 'p', { ownerId: leo.accountId, title: 'On-call rota', restriction: { read: [], update: [{ kind: 'user', id: L }] } })], { others: [leo] });
    const f = analyse(s).findings[0]!;
    expect(codes(f.reasons)).toEqual(['R_EDIT_LOCKED:35', 'R_RUNBOOK:15', 'R_SOLE:15']);
    expect(f.severity).toBe(65);
  });

  it('co-authored pages lose 20 points', () => {
    const s = snap([obj('C1', 'p', { ownerId: L, contributors: [L, leo.accountId] })], { others: [leo] });
    const f = analyse(s).findings[0]!;
    expect(f.severity).toBe(0);
    expect(f.reasons.some((r) => r.code === 'R_COAUTHORED')).toBe(true);
  });

  it('issue criticality: priority, due within 14 days of the last day, in progress', () => {
    const s = snap([obj('J9', 'I-1', { assigneeId: L, statusCategory: 'indeterminate', priority: 'Highest', dueDate: '2026-12-20' })]);
    const near = analyse(s, {}, { caseId: 'c', lastDay: '2026-12-10' }).findings[0]!;
    expect(codes(near.reasons)).toEqual(['R_ONLY_PARTICIPANT:20', 'R_PRIORITY:10', 'R_DUE_SOON:10', 'R_IN_PROGRESS:5']);
    const far = analyse(s, {}, { caseId: 'c', today: '2026-11-01' }).findings[0]!;
    expect(far.reasons.some((r) => r.code === 'R_DUE_SOON')).toBe(false);
  });

  it('severity is clamped to 0..100', () => {
    const s = snap([obj('J11', 'r', { admins: [{ kind: 'user', id: L }], linkedFromIncident: true })]);
    const f = analyse(s).findings[0]!;
    expect(f.severity).toBeLessThanOrEqual(100);
    expect(f.severity).toBeGreaterThanOrEqual(0);
  });
});
