import { describe, expect, it } from 'vitest';
import { analyse, headlineSentence, panelSummary, rowSentence } from '../../src/engine';
import { L, obj, person, snap } from '../helpers';

const leo = person('acc-leo', 'Leo');
const user = (id: string) => ({ kind: 'user' as const, id });

describe('headlineSentence', () => {
  it('leaves out "(0 critical)" when nothing is critical', () => {
    const a = analyse(snap([obj('J1', 'f1', { ownerId: L, shares: [{ type: 'project', id: 'OPS' }] })]));
    expect(a.headline.critical).toBe(0);
    expect(headlineSentence(a, 'Maya')).toBe('If Maya were deactivated today, 1 thing would break, lock or go dark.');
  });

  it('keeps the critical count when there is one', () => {
    const a = analyse(snap([obj('J1', 'f1', { ownerId: L })]));
    const withCritical = { ...a, headline: { ...a.headline, total: 3, critical: 2 } };
    expect(headlineSentence(withCritical, 'Maya')).toBe('If Maya were deactivated today, 3 things would break, lock or go dark (2 critical).');
  });

  it('role change: no "(0 critical)" either', () => {
    const a = analyse(snap([obj('J1', 'f1', { ownerId: L, shares: [{ type: 'project', id: 'OPS' }] })]));
    expect(headlineSentence(a, 'Maya', false, ['OPS'])).toBe('Maya holds 1 thing in OPS that needs a new owner before the move.');
  });
});

describe('rowSentence for LOCKS', () => {
  const s = snap([
    obj('C4', 'DEMO', { title: 'Demo space', admins: [user(L)] }),
    obj('J11', 'OPS:1', { title: 'Administrators role in OPS', admins: [user(L)] }),
    obj('C1', 'p1', { title: 'On-call rota', ownerId: leo.accountId, restriction: { read: [], update: [user(L)] } }),
  ], { others: [leo] });
  const a = analyse(s);
  const sentence = (surface: string) => rowSentence(a.findings.find((f) => f.surface === surface)!, s);

  it('C4 says the person is the only named space admin, not that the space is "locked to" them', () => {
    expect(sentence('C4')).toBe('Demo space: Maya Leaver is the only named space admin. Nobody else can change its permissions after deactivation.');
  });

  it('J11 says the person is the only member of the role', () => {
    expect(sentence('J11')).toBe('Administrators role in OPS: Maya Leaver is the only member. Nobody else can do what this role allows after deactivation.');
  });

  it('C2 page lock keeps the "locked to" wording', () => {
    expect(sentence('C2')).toBe('On-call rota: locked to Maya Leaver only. Nobody else can change it after deactivation.');
  });
});

describe('headline counts objects, not findings', () => {
  // One page that is owned (C1), edit-locked (C2) and view-locked (C3): three findings, one object.
  const s = snap([
    obj('C1', 'p1', { title: 'Rota', ownerId: L, restriction: { read: [user(L)], update: [user(L)] } }),
    obj('J1', 'f1', { ownerId: L, shares: [{ type: 'project', id: 'OPS' }] }),
  ]);
  const a = analyse(s);

  it('byTier adds up to the headline total', () => {
    expect(a.findings.length).toBeGreaterThan(a.headline.total);
    const sum = Object.values(a.headline.byTier).reduce((n, x) => n + x, 0);
    expect(sum).toBe(a.headline.total);
  });

  it('blocking counts objects with an unresolved break, lock, dark or misroute finding', () => {
    expect(a.headline.blocking).toBe(1); // the locked page; the shared filter only ORPHANS
  });

  it('the open-items verdict reason leaves out "(0 critical)"', () => {
    const v = analyse(s, undefined, { attestations: { J15: { by: 'x', at: '2026-12-01', note: 'checked' } } } as never).verdict;
    expect(v.reasons[0]!.text).toBe('1 item(s) still break, lock, go dark or misroute');
  });
});

describe('panelSummary (issue panel line)', () => {
  it('before any plan: flagged and blocking, no "0 to do"', () => {
    expect(panelSummary({ total: 36, blocking: 9 }, { toFix: 0, done: 0, manual: 0 }))
      .toBe('36 flagged · 9 block deactivation');
  });
  it('with a plan: adds moved, to do and by-hand counts that are non-zero', () => {
    expect(panelSummary({ total: 36, blocking: 2 }, { toFix: 3, done: 25, manual: 1 }))
      .toBe('36 flagged · 2 block deactivation · 25 moved and checked · 3 to do · 1 by hand');
  });
  it('nothing blocking says so', () => {
    expect(panelSummary({ total: 4, blocking: 0 }, { toFix: 0, done: 4, manual: 0 }))
      .toBe('4 flagged · nothing blocks deactivation · 4 moved and checked');
  });
});

describe('rowSentence for MISROUTES', () => {
  const s = snap([
    obj('J8', 'OPS:10', { title: 'Payments API (OPS)', leadId: L, defaultAssigneeIsLead: true }),
    obj('J7', 'OPS', { title: 'Ops (OPS)', leadId: L, defaultAssigneeIsLead: true }),
  ]);
  const a = analyse(s);
  const sentence = (surface: string) => rowSentence(a.findings.find((f) => f.surface === surface)!, s);

  // Filmed on a live site (V5, 15 Dec 2026): Jira does not keep sending work to a deactivated component lead.
  it('J8 says new work falls back to the project default, not that it keeps going to the leaver', () => {
    expect(sentence('J8')).toBe("Payments API (OPS): new work defaults to the component lead. After deactivation, new work stops reaching Maya Leaver and silently falls back to the project's default assignee.");
  });

  it('other routes say the work goes to someone else, or to nobody', () => {
    expect(sentence('J7')).toBe('Ops (OPS): new work defaults to the project lead. After deactivation, new work meant for Maya Leaver goes to someone else, or to nobody.');
  });
});
