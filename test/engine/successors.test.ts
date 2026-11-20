import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyse, buildPlan } from '../../src/engine';
import type { OwnedObject } from '../../src/shared/types';
import { activity, L, obj, person, ref, snap } from '../helpers';

const leo = person('acc-leo', 'Leo');
const priya = person('acc-priya', 'Priya');
const sam = person('acc-sam', 'Sam');
const gone = person('acc-gone', 'Gone', { active: false });
const bot = person('acc-bot', 'Bot', { accountType: 'app' });

describe('successor points table (§9.6.2)', () => {
  it('co-author, commenter, consumer, direct share, team, project, component, manager, default', () => {
    const s = snap([
      obj('C1', 'p', { ownerId: L, spaceKey: 'OPS', contributors: [L, leo.accountId] }),
      obj('J9', 'I-1', { assigneeId: L, statusCategory: 'new', projectKey: 'PAY', componentId: 'c1', commenters: { [priya.accountId]: 5 } }),
      obj('J1', 'f', { ownerId: L, shares: [{ type: 'user', id: sam.accountId }] }),
      obj('J3', 'd', { ownerId: priya.accountId, uses: [ref('J1', 'f')] }),
    ], {
      others: [leo, priya, sam],
      activity: {
        [L]: activity(L, { teams: ['t1'] }),
        [leo.accountId]: activity(leo.accountId, { teams: ['t1'], spacesEdited90d: { OPS: 4 } }),
        [priya.accountId]: activity(priya.accountId, { projectIssues90d: { PAY: 5 }, componentIssues90d: { c1: 2 } }),
      },
    });
    const a = analyse(s, { defaultSuccessor: sam.accountId }, { caseId: 'c', managerId: sam.accountId });
    const page = a.suggestions['C1:p']!;
    expect(page[0]!.accountId).toBe(leo.accountId);
    expect(page[0]!.reasons.map((r) => `${r.code}:${r.points}`)).toEqual(['S_COAUTHOR:4', 'S_SAME_TEAM:2', 'S_SPACE_EDITS:2']);
    expect(page[0]!.points).toBe(8);
    expect(page[0]!.confidence).toBe('HIGH');

    const issue = a.suggestions['J9:I-1']!;
    expect(issue[0]!.accountId).toBe(priya.accountId);
    expect(issue[0]!.reasons.map((r) => `${r.code}:${r.points}`)).toEqual(['S_COMMENTED:9', 'S_PROJECT_ITEMS:3', 'S_COMPONENT_ITEMS:2']);

    const filter = a.suggestions['J1:f']!;
    expect(filter.map((x) => x.accountId)).toEqual([priya.accountId, sam.accountId, leo.accountId]);
    expect(filter[1]!.reasons.map((r) => r.code)).toEqual(['S_SHARED', 'S_MANAGER', 'S_DEFAULT']);
  });

  it('REST-only mode drops team evidence', () => {
    const s = snap([obj('C1', 'p', { ownerId: L, contributors: [L, leo.accountId] })], {
      others: [leo], activity: { [L]: activity(L, { teams: ['t1'] }), [leo.accountId]: activity(leo.accountId, { teams: ['t1'] }) },
    });
    expect(analyse(s, { useGraph: false }).suggestions['C1:p']![0]!.points).toBe(4);
  });

  it('I-9: never suggests or plans the leaver, inactive, app or customer accounts', () => {
    const cust = person('acc-cust', 'Cust', { accountType: 'customer' });
    const s = snap([obj('C1', 'p', { ownerId: L, contributors: [L, gone.accountId, bot.accountId, cust.accountId, leo.accountId] })], { others: [leo, gone, bot, cust] });
    const a = analyse(s);
    expect(a.suggestions['C1:p']!.map((x) => x.accountId)).toEqual([leo.accountId]);
    for (const bad of [L, gone.accountId, bot.accountId, cust.accountId]) {
      const plan = buildPlan({ caseId: 'c', snapshot: s, analysis: a, settings: { runbookLabels: [], blockOnCriticalKnowledge: false, requireChecklist: true, useGraph: true }, decisions: { 'C1:p': { kind: 'TRANSFER', to: bad, by: 'admin' } } });
      expect(plan.items.filter((i) => i.to === bad)).toEqual([]);
      expect(plan.blocked.map((b) => b.rowKey)).toEqual(['C1:p']);
    }
  });

  it('eligibility: not assignable -> needs a role grant; no space view -> ineligible', () => {
    const s = snap([
      obj('J7', 'PAY', { leadId: L, projectKey: 'PAY', grantRoleId: '10001' }),
      obj('C1', 'p', { ownerId: L, spaceKey: 'OPS', contributors: [L, leo.accountId, priya.accountId] }),
    ], {
      others: [leo, priya],
      projectMembers: { PAY: [leo.accountId] },
      access: { [leo.accountId]: { assignable: { PAY: false }, spaceView: { OPS: false } }, [priya.accountId]: { spaceView: { OPS: true } } },
    });
    const a = analyse(s);
    const lead = a.suggestions['J7:PAY']!.find((x) => x.accountId === leo.accountId)!;
    expect(lead.eligible).toBe(true);
    expect(lead.needs).toEqual([{ kind: 'project-role', target: 'PAY', detail: '10001' }]);
    const page = a.suggestions['C1:p']!;
    expect(page.find((x) => x.accountId === leo.accountId)!.eligible).toBe(false);
    expect(a.rows.find((r) => r.key === 'C1:p')!.defaultDecision).toBe('TRANSFER');
  });

  it('LOW best candidate -> walkthrough; nobody -> pick someone', () => {
    const s = snap([
      obj('J9', 'I-1', { assigneeId: L, statusCategory: 'new', projectKey: 'PAY' }),
      obj('J9', 'I-2', { assigneeId: L, statusCategory: 'new', projectKey: 'NONE' }),
    ], { others: [leo], activity: { [leo.accountId]: activity(leo.accountId, { projectIssues90d: { PAY: 1 } }) } });
    const a = analyse(s);
    expect(a.rows.find((r) => r.key === 'J9:I-1')!.defaultDecision).toBe('WALKTHROUGH');
    expect(a.rows.find((r) => r.key === 'J9:I-2')!.defaultDecision).toBe('PICK');
  });

  it('I-18: with equal evidence no candidate receives more than ceil(items/candidates)+1', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 1, max: 6 }), (items, cands) => {
      const people = Array.from({ length: cands }, (_, i) => person(`acc-c${i}`));
      const objects: OwnedObject[] = Array.from({ length: items }, (_, i) => obj('J1', `f${String(i).padStart(3, '0')}`, {
        ownerId: L, shares: people.map((p) => ({ type: 'user' as const, id: p.accountId })),
      }));
      const s = snap(objects, { others: people });
      const a = analyse(s);
      const counts = new Map<string, number>();
      for (const row of a.rows) {
        const top = row.suggestions.find((x) => x.eligible);
        if (top) counts.set(top.accountId, (counts.get(top.accountId) ?? 0) + 1);
      }
      const max = Math.max(...counts.values());
      return max <= Math.ceil(items / cands) + 1;
    }), { numRuns: 60 });
  });

  it('admin overrides are fixed and count toward load', () => {
    const objects = Array.from({ length: 4 }, (_, i) => obj('J1', `f${i}`, { ownerId: L, shares: [{ type: 'user', id: leo.accountId }, { type: 'user', id: priya.accountId }] }));
    const s = snap(objects, { others: [leo, priya] });
    const a = analyse(s, {}, undefined, { 'J1:f0': { kind: 'TRANSFER', to: leo.accountId, by: 'admin' }, 'J1:f1': { kind: 'TRANSFER', to: leo.accountId, by: 'admin' } });
    expect(a.suggestions['J1:f2']![0]!.accountId).toBe(priya.accountId);
  });
});
