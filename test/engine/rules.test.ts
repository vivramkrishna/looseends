import { describe, expect, it } from 'vitest';
import { analyse, resolveFactRef } from '../../src/engine';
import type { Finding } from '../../src/shared/types';
import { L, obj, person, ref, snap } from '../helpers';

const leo = person('acc-leo', 'Leo');
const modes = (fs: Finding[], surface?: string) => fs.filter((f) => !surface || f.surface === surface).map((f) => `${f.surface}:${f.ref.id}:${f.mode}`).sort();

describe('surface rules (§9.3)', () => {
  it('C2/C3/C4/J11: app accounts do not count as someone else (live finding F-008)', () => {
    const bot = person('acc-bot', 'Chat Notifications', { accountType: 'app' });
    const user = (id: string) => ({ kind: 'user' as const, id });
    const s = snap([
      obj('C4', 'DEMO', { admins: [user(L), user('acc-bot'), user('acc-loose-ends')] }),
      obj('C4', 'TEAM', { admins: [user(L), user('acc-bot'), user(leo.accountId)] }),
      obj('C1', 'p1', { ownerId: leo.accountId, restriction: { read: [user(L), user('acc-bot')], update: [user(L), user('acc-bot')] } }),
      obj('J11', 'OPS:1', { admins: [user(L), user('acc-loose-ends')] }),
    ], { others: [leo, bot] });
    const a = analyse(s, { appAccountId: 'acc-loose-ends' });
    expect(modes(a.findings)).toEqual(['C2:p1:LOCKS', 'C3:p1:DARK', 'C4:DEMO:LOCKS', 'J11:OPS:1:LOCKS']);
  });

  it('J1: owned filter is ORPHANS; private + used by someone else is DARK; JQL mention by others is J13 STALE', () => {
    const s = snap([
      obj('J1', 'f1', { ownerId: L, shares: [{ type: 'project', id: 'OPS' }] }),
      obj('J1', 'f2', { ownerId: L, shares: [] }),
      obj('J3', 'd1', { ownerId: leo.accountId, uses: [ref('J1', 'f2')] }),
      obj('J1', 'f3', { ownerId: leo.accountId, jql: `assignee = "${L}"` }),
      obj('J1', 'f4', { ownerId: leo.accountId, jql: 'assignee = currentUser()' }), // decoy
    ], { others: [leo] });
    const a = analyse(s);
    expect(modes(a.findings)).toEqual(['J13:f3:STALE', 'J1:f1:ORPHANS', 'J1:f2:DARK', 'J4:d1:BREAKS']);
  });

  it('J1: private filter used by the leaver\'s own broadly shared dashboard is DARK', () => {
    const s = snap([
      obj('J1', 'f', { ownerId: L }),
      obj('J3', 'd', { ownerId: L, shares: [{ type: 'authenticated' }], uses: [ref('J1', 'f')] }),
    ]);
    expect(modes(analyse(s).findings)).toEqual(['J1:f:DARK', 'J3:d:ORPHANS']);
  });

  it('J1: DARK also when the link is only on the filter\'s usedBy list, and the fact resolves', () => {
    const s = snap([obj('J1', 'f', { ownerId: L, usedBy: [ref('J3', 'd')] }), obj('J3', 'd', { ownerId: leo.accountId })], { others: [leo] });
    const f = analyse(s).findings.find((x) => x.ref.id === 'f')!;
    expect(f.mode).toBe('DARK');
    expect(f.reasons.map((r) => r.factRef)).toContain('obj:J1:f.usedBy');
    expect(f.reasons.every((r) => !r.factRef || resolveFactRef(r.factRef, s) !== undefined)).toBe(true);
  });

  it('J4 needs a private leaver filter; a shared filter on someone else\'s dashboard is not a break', () => {
    const s = snap([
      obj('J1', 'f', { ownerId: L, shares: [{ type: 'group', id: 'staff' }] }),
      obj('J3', 'd', { ownerId: leo.accountId, uses: [ref('J1', 'f')] }),
    ], { others: [leo] });
    expect(modes(analyse(s).findings)).toEqual(['J1:f:ORPHANS']);
  });

  it('J5: board on a leaver filter, fixed by moving the filter; adds a J6 checklist item', () => {
    const s = snap([obj('J1', 'f', { ownerId: L, shares: [{ type: 'project', id: 'OPS' }] }), obj('J5', 'b', { uses: [ref('J1', 'f')] })]);
    const a = analyse(s);
    const board = a.findings.find((f) => f.surface === 'J5')!;
    expect(board.mode).toBe('ORPHANS');
    expect(board.fixActions).toEqual([{ ref: ref('J1', 'f'), action: 'FILTER_OWNER' }]);
    expect(a.checklist.map((c) => c.key)).toContain('J6:b');
    expect(a.rows.find((r) => r.key === 'J1:f')!.findings.map((f) => f.refKey)).toEqual(['J1:f', 'J5:b']);
  });

  it('J7/J8: lead is MISROUTES when new work defaults to the lead, else ORPHANS', () => {
    const s = snap([
      obj('J7', 'P1', { leadId: L, projectKey: 'P1', defaultAssigneeIsLead: true }),
      obj('J7', 'P2', { leadId: L, projectKey: 'P2' }),
      obj('J8', 'c1', { leadId: L, defaultAssigneeIsLead: true }),
      obj('J8', 'c2', { leadId: leo.accountId, defaultAssigneeIsLead: true }), // decoy
    ], { others: [leo] });
    expect(modes(analyse(s).findings)).toEqual(['J7:P1:MISROUTES', 'J7:P2:ORPHANS', 'J8:c1:MISROUTES']);
  });

  it('J9/J10/J14: open issues only; KNOWLEDGE when nobody else worked on it', () => {
    const s = snap([
      obj('J9', 'I-1', { assigneeId: L, statusCategory: 'new' }),
      obj('J9', 'I-2', { assigneeId: L, statusCategory: 'indeterminate', commenters: { [leo.accountId]: 2 } }),
      obj('J9', 'I-3', { assigneeId: L, statusCategory: 'done' }),
      obj('J9', 'I-4', { assigneeId: leo.accountId, statusCategory: 'new', userFields: { customfield_1: [L] }, approvers: [L] }),
    ], { others: [leo] });
    expect(modes(analyse(s).findings)).toEqual(['J10:I-4:STALE', 'J14:I-4:BREAKS', 'J9:I-1:KNOWLEDGE', 'J9:I-2:ORPHANS']);
  });

  it('J11/J12/C4: sole user with no group is LOCKS; any group fallback is not', () => {
    const s = snap([
      obj('J11', 'P1/10002', { admins: [{ kind: 'user', id: L }] }),
      obj('J11', 'P2/10002', { admins: [{ kind: 'user', id: L }, { kind: 'group', id: 'admins' }] }),
      obj('J12', 's1/BROWSE', { admins: [{ kind: 'user', id: L }] }),
      obj('J12', 's1/EDIT', { admins: [{ kind: 'user', id: L }, { kind: 'role', id: 'Developers' }] }),
      obj('C4', 'OPS', { admins: [{ kind: 'user', id: L }] }),
      obj('C4', 'ENG', { admins: [{ kind: 'user', id: L }, { kind: 'user', id: leo.accountId }] }),
    ], { others: [leo] });
    expect(modes(analyse(s).findings)).toEqual(['C4:OPS:LOCKS', 'J11:P1/10002:LOCKS', 'J12:s1/BROWSE:LOCKS']);
  });

  it('pages: owner, edit lock, read lock, sole author, mentions, personal space', () => {
    const s = snap([
      obj('C1', 'p1', { ownerId: L, contributors: [L], restriction: { read: [], update: [{ kind: 'user', id: L }] } }),
      obj('C1', 'p2', { ownerId: leo.accountId, contributors: [leo.accountId, L], restriction: { read: [{ kind: 'user', id: L }], update: [] } }),
      obj('C1', 'p3', { ownerId: leo.accountId, restriction: { read: [], update: [{ kind: 'user', id: L }, { kind: 'group', id: 'g' }] } }), // decoy
      obj('C1', 'p4', { ownerId: leo.accountId, mentions: [L] }),
      obj('C1', 'p5', { ownerId: L, mentions: [L], personalSpaceOf: L, title: 'Deploy runbook', contributors: [L, leo.accountId] }),
    ], { others: [leo] });
    expect(modes(analyse(s).findings)).toEqual([
      'C1:p1:ORPHANS', 'C1:p5:ORPHANS', 'C2:p1:LOCKS', 'C3:p2:DARK', 'C5:p5:DARK', 'C6:p1:KNOWLEDGE', 'C8:p4:STALE',
    ]);
  });

  it('C7, X1, X2, J2', () => {
    const s = snap([
      obj('C7', 't1', { assigneeId: L }),
      obj('X1', 'team1', { members: [L], sources: ['GRAPH'] }),
      obj('X1', 'team2', { members: [L, leo.accountId], sources: ['GRAPH'] }),
      obj('X2', 'goal1', { ownerId: L, sources: ['GRAPH'] }),
      obj('J2', 'sub1', { ownerId: L }),
    ], { others: [leo] });
    expect(modes(analyse(s).findings)).toEqual(['C7:t1:STALE', 'J2:sub1:BREAKS', 'X1:team1:ORPHANS', 'X2:goal1:ORPHANS']);
  });

  it('graph-only objects disappear in REST-only mode', () => {
    const s = snap([obj('X2', 'goal1', { ownerId: L, sources: ['GRAPH'] })]);
    expect(analyse(s, { useGraph: false }).findings).toEqual([]);
  });

  it('J15: one finding per (rule, mode) from the automation scan', () => {
    const s = snap([], {
      automation: {
        source: 'EXPORT', uploadedAt: 'x', ruleCount: 3, warnings: [],
        rules: [
          { ruleId: '1', name: 'Runs as Maya', state: 'ENABLED', scope: 'global', hits: [{ path: 'actor.value', kind: 'actor' }, { path: 'authorAccountId', kind: 'owner' }] },
          { ruleId: '2', name: 'Assign to Maya', state: 'DISABLED', scope: '10001', hits: [{ path: 'components[0].value', kind: 'assigns' }] },
        ],
      },
    });
    const a = analyse(s);
    expect(modes(a.findings)).toEqual(['J15:1:BREAKS', 'J15:1:ORPHANS', 'J15:2:MISROUTES']);
    expect(a.findings.find((f) => f.ref.id === '2')!.severity).toBe(10); // 30 - 20 disabled
  });

  it('an object of a different person with the same display name is not flagged', () => {
    const twin = person('acc-twin', 'Maya Leaver');
    const s = snap([obj('J1', 'f', { ownerId: twin.accountId }), obj('C1', 'p', { ownerId: twin.accountId, contributors: [twin.accountId] })], { others: [twin] });
    expect(analyse(s).findings).toEqual([]);
  });

  it('headline counts distinct objects, not findings', () => {
    const s = snap([obj('C1', 'p1', { ownerId: L, contributors: [L], restriction: { read: [], update: [{ kind: 'user', id: L }] } })]);
    const a = analyse(s);
    expect(a.findings).toHaveLength(3);
    expect(a.headline.total).toBe(1);
    expect(a.headline.byMode.LOCKS).toBe(1);
  });
});
