import { describe, expect, it } from 'vitest';
import { analyse, buildPlan, resolveSettings } from '../../src/engine';
import { auditCsv, BOM, csvCell, planCsv } from '../../src/engine/runbook/csv';
import { buildRunbook, esc, runbookTitle } from '../../src/engine/runbook/storage';
import { appendAudit } from '../../src/shared/audit';
import { L, obj, person, snap } from '../helpers';

const leo = person('acc-leo', 'Leo <script>');

function scenario() {
  const s = snap([
    obj('C1', 'p', { ownerId: L, spaceKey: 'OPS', title: 'Deploy <runbook> & "notes"', contributors: [L, leo.accountId], restriction: { read: [], update: [{ kind: 'user', id: L }] } }),
    obj('J1', 'f', { ownerId: L, title: '=HYPERLINK("x")', url: 'javascript:alert(1)' }),
  ], { others: [leo] });
  const settings = resolveSettings({ defaultSuccessor: leo.accountId });
  const a0 = analyse(s, settings);
  const items = buildPlan({ caseId: 'c', snapshot: s, analysis: a0, settings }).items.map((i) => ({ ...i, state: 'VERIFIED' as const }));
  const a = analyse(s, settings, { caseId: 'c', planItems: items });
  return { s, a, items };
}

describe('runbook (§12.6)', () => {
  it('escapes every value and drops non-http links', () => {
    const { s, a, items } = scenario();
    const page = buildRunbook({ snapshot: s, analysis: a, items, date: '2026-12-01', caseOwnerName: 'Admin', checklist: a.checklist, ticks: {} });
    expect(page).not.toContain('<script>');
    expect(page).not.toContain('javascript:');
    expect(page).toContain('Deploy &lt;runbook&gt; &amp; &quot;notes&quot;');
    expect(page).toContain('Leo &lt;script&gt;');
    for (const h of ['What moved', 'Kept as is or not needed', 'Who to ask now', 'Only Maya Leaver knew', 'Check by hand', 'What we could not check']) expect(page).toContain(h);
    expect(page).toContain('Nothing here was written by AI.');
    expect(runbookTitle('Maya', '2026-12-01')).toBe('Handover: Maya (2026-12-01)');
    expect(esc(`'`)).toBe('&#39;');
  });
});

describe('csv (§12.7)', () => {
  it('BOM, RFC 4180 quoting, CRLF and formula guard', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=1+1')).toBe(`'=1+1`);
    expect(csvCell('-5')).toBe(`'-5`);
    const { s, a, items } = scenario();
    const csv = planCsv(items, a, s);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.split('\r\n')[0]).toBe(`${BOM}surface,object_id,title,url,action,from_name,to_name,state,verified_at,executed_by,reason`);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('audit csv has one row per entry', () => {
    const e1 = appendAudit(undefined, { at: 't1', actor: 'a', type: 'scan', payload: { n: 1 } });
    const e2 = appendAudit(e1, { at: 't2', actor: 'a', type: 'apply', payload: { n: 2 } });
    expect(auditCsv([e2, e1]).trim().split('\r\n')).toHaveLength(3);
  });
});
