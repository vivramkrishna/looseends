import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ACTION_RANK, analyse, approvePlan, buildPlan, isBlocking, isResolved, P0_SURFACES, resolveSettings,
} from '../../src/engine';
import type { CaseState, Coverage, OrgSnapshot, PlanItem } from '../../src/shared/types';
import { L, obj, person, ref, snap } from '../helpers';

const leo = person('acc-leo', 'Leo');
const priya = person('acc-priya', 'Priya');
const settings = resolveSettings({ defaultSuccessor: 'acc-priya' });

function richSnapshot(): OrgSnapshot {
  return snap([
    obj('J7', 'PAY', { leadId: L, projectKey: 'PAY', defaultAssigneeIsLead: true, grantRoleId: '10001' }),
    obj('J1', 'f', { ownerId: L, shares: [{ type: 'user', id: leo.accountId }] }),
    obj('J3', 'd', { ownerId: L, shares: [{ type: 'authenticated' }], uses: [ref('J1', 'f')] }),
    obj('C1', 'p', { ownerId: L, spaceKey: 'OPS', title: 'Incident runbook', contributors: [L], restriction: { read: [], update: [{ kind: 'user', id: L }] } }),
    obj('J9', 'PAY-1', { assigneeId: L, statusCategory: 'new', projectKey: 'PAY', commenters: { [leo.accountId]: 3 } }),
    obj('J11', 'PAY/10002', { projectKey: 'PAY', admins: [{ kind: 'user', id: L }] }),
  ], {
    others: [leo, priya],
    projectMembers: { PAY: [leo.accountId, priya.accountId] },
    access: { [leo.accountId]: { assignable: { PAY: false } } },
  });
}

function ticksFor(a: ReturnType<typeof analyse>): CaseState['checklist'] {
  return Object.fromEntries(a.checklist.map((c) => [c.key, { state: 'done' as const, by: 'admin', at: 'now' }]));
}

describe('plan builder (§9.7)', () => {
  it('orders grants, restrictions, filters, dashboards, leads, page owner, issues, tasks', () => {
    const s = richSnapshot();
    const a = analyse(s, settings);
    const { items, blocked } = buildPlan({ caseId: 'c1', snapshot: s, analysis: a, settings, decisions: { 'J7:PAY': { kind: 'TRANSFER', to: leo.accountId, by: 'admin' } } });
    expect(blocked).toEqual([]);
    const ranks = items.map((i) => ACTION_RANK[i.action]);
    expect([...ranks].sort((x, y) => x - y)).toEqual(ranks);
    expect(items.map((i) => i.order)).toEqual(items.map((_, k) => k + 1));
    // I-10: the role grant for Leo comes before Leo becomes project lead
    const grant = items.find((i) => i.action === 'ROLE_ACTOR_ADD' && i.ref.id === 'PAY')!;
    const lead = items.find((i) => i.action === 'PROJECT_LEAD')!;
    expect(grant.order).toBeLessThan(lead.order);
    expect(grant.warnings).toContain('widens access');
  });

  it('I-11: no plan item removes access; restriction fixes add the successor', () => {
    fc.assert(fc.property(fc.constantFrom(leo.accountId, priya.accountId), (to) => {
      const s = richSnapshot();
      const a = analyse(s, settings);
      const decisions = Object.fromEntries(a.rows.map((r) => [r.key, { kind: 'TRANSFER' as const, to, by: 'admin' }]));
      const { items } = buildPlan({ caseId: 'c', snapshot: s, analysis: a, settings, decisions });
      return items.every((i) => !/REMOVE|DELETE/.test(i.action)) && items.filter((i) => i.action === 'PAGE_RESTRICTION_ADD').every((i) => i.to === to);
    }));
  });

  it('ids are stable sha256 and re-planning keeps execution state (I-6 key)', () => {
    const s = richSnapshot();
    const a = analyse(s, settings);
    const first = buildPlan({ caseId: 'c', snapshot: s, analysis: a, settings }).items;
    const verified = first.map((i) => ({ ...i, state: 'VERIFIED' as const }));
    const again = buildPlan({ caseId: 'c', snapshot: s, analysis: a, settings, existing: verified }).items;
    expect(again.map((i) => i.id)).toEqual(first.map((i) => i.id));
    expect(again.every((i) => i.state === 'VERIFIED')).toBe(true);
    expect(first.every((i) => /^[0-9a-f]{64}$/.test(i.id))).toBe(true);
  });

  it('KEEP needs a reason', () => {
    const s = richSnapshot();
    const a = analyse(s, settings);
    const r = buildPlan({ caseId: 'c', snapshot: s, analysis: a, settings, decisions: { 'J1:f': { kind: 'KEEP', reason: ' ', by: 'admin' } } });
    expect(r.blocked).toEqual([{ rowKey: 'J1:f', reason: 'a reason is required' }]);
  });

  it('page needing space access becomes a manual step, never a silent grant', () => {
    const s = snap([obj('C1', 'p', { ownerId: L, spaceKey: 'OPS', contributors: [L, leo.accountId] })], { others: [leo], access: { [leo.accountId]: { spaceView: { OPS: false } } } });
    const a = analyse(s, settings);
    const { items } = buildPlan({ caseId: 'c', snapshot: s, analysis: a, settings, decisions: { 'C1:p': { kind: 'TRANSFER', to: leo.accountId, by: 'admin' } } });
    expect(items.map((i) => `${i.action}:${i.detail}`)).toEqual(['MANUAL:PAGE_OWNER']);
  });
});

describe('verdict (§9.8)', () => {
  it('walks NOT_READY -> READY as items verify and the checklist is ticked', () => {
    const s = richSnapshot();
    const a0 = analyse(s, settings);
    expect(a0.verdict.value).toBe('NOT_READY');
    const plan = approvePlan(buildPlan({ caseId: 'c', snapshot: s, analysis: a0, settings }).items);
    const done = plan.map((i) => ({ ...i, state: 'VERIFIED' as const }));
    const a1 = analyse(s, settings, { caseId: 'c', planItems: done });
    expect(a1.verdict.value).toBe('NOT_READY');
    expect(a1.verdict.reasons[0]!.code).toBe('V_CHECKLIST');
    const a2 = analyse(s, settings, { caseId: 'c', planItems: done, checklist: ticksFor(a1) });
    expect(a2.verdict.value).toBe('READY');
  });

  it('missing automation export -> CANNOT_DETERMINE unless attested', () => {
    const s = snap([], {});
    delete s.automation;
    expect(analyse(s, settings).verdict.value).toBe('CANNOT_DETERMINE');
    const a = analyse(s, settings, { caseId: 'c', attestations: { J15: { by: 'admin', at: 'now', note: 'We do not use automation' } } });
    expect(a.verdict.value).toBe('NOT_READY'); // checklist still open
  });

  it('KEEP with a reason resolves; ORPHANS/STALE never block', () => {
    const s = snap([obj('J7', 'P', { leadId: L, defaultAssigneeIsLead: true }), obj('J1', 'f', { ownerId: L })]);
    const a = analyse(s, settings);
    const blocking = a.findings.filter((f) => isBlocking(f, settings));
    expect(blocking.map((f) => f.ref.id)).toEqual(['P']);
    const keep: PlanItem = { id: 'k', ref: ref('J7', 'P'), action: 'KEEP', order: 1, decidedBy: 'admin', reason: 'Team disbanding', state: 'PLANNED' };
    expect(isResolved(blocking[0]!, [keep])).toBe(true);
    expect(isResolved(blocking[0]!, [{ ...keep, reason: '' }])).toBe(false);
  });

  it('I-1: READY is impossible when any P0 coverage is incomplete and not attested', () => {
    const statuses: Coverage['status'][] = ['complete', 'partial', 'denied', 'failed', 'skipped'];
    fc.assert(fc.property(
      fc.array(fc.constantFrom(...statuses), { minLength: P0_SURFACES.length, maxLength: P0_SURFACES.length }),
      fc.array(fc.boolean(), { minLength: P0_SURFACES.length, maxLength: P0_SURFACES.length }),
      fc.array(fc.boolean(), { minLength: P0_SURFACES.length, maxLength: P0_SURFACES.length }),
      (st, attested, notApplicable) => {
        const s = snap([]);
        s.coverage = P0_SURFACES.map((surface, i) => ({ surface, status: st[i]!, found: 0, scanned: 0, source: 'REST', notApplicable: notApplicable[i]! && st[i] === 'skipped' }));
        const attestations = Object.fromEntries(P0_SURFACES.filter((_, i) => attested[i]).map((x) => [x, { by: 'a', at: 'n', note: 'checked' }]));
        const a0 = analyse(s, settings);
        const a = analyse(s, settings, { caseId: 'c', attestations, checklist: ticksFor(a0) });
        const gap = P0_SURFACES.some((x, i) => st[i] !== 'complete' && !(notApplicable[i] && st[i] === 'skipped') && !attested[i]);
        return !gap || a.verdict.value !== 'READY';
      },
    ), { numRuns: 300 });
  });

  it('I-2 and I-3: READY implies every blocking finding is resolved; adding an unresolved blocker never yields READY', () => {
    fc.assert(fc.property(fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }), (verify) => {
      const s = richSnapshot();
      const a0 = analyse(s, settings);
      const plan = buildPlan({ caseId: 'c', snapshot: s, analysis: a0, settings }).items
        .map((i, k) => ({ ...i, state: verify[k % 6] ? 'VERIFIED' as const : 'APPROVED' as const }));
      const st: CaseState = { caseId: 'c', planItems: plan, checklist: ticksFor(a0) };
      const a = analyse(s, settings, st);
      if (a.verdict.value === 'READY') {
        if (!a.findings.filter((f) => isBlocking(f, settings)).every((f) => isResolved(f, plan))) return false;
      }
      const s2 = { ...s, objects: [...s.objects, obj('J8', 'new', { leadId: L, defaultAssigneeIsLead: true })] };
      const b = analyse(s2, settings, st);
      return b.verdict.value !== 'READY' && b.headline.total >= a.headline.total;
    }), { numRuns: 64 });
  });
});
