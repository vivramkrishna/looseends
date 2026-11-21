import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyse } from '../../src/engine';
import { compareScans, MAX_DEPTH, parseAutomationExport } from '../../src/engine/automation/parse';
import { manualSteps } from '../../src/engine/automation/instructions';
import { L, snap } from '../helpers';

const sample = () => readFileSync(new URL('../../static/samples/automation-sample.json', import.meta.url), 'utf8').replaceAll('{{LEAVER_ACCOUNT_ID}}', L);
const opts = { uploadedAt: '2026-12-01T00:00:00Z' };

describe('automation export parser (§13.3)', () => {
  it('real rule from the dev site (S12): actor, owner, assign and user condition at the recorded paths', () => {
    const raw = readFileSync(new URL('../fixtures/api/automation-rule-real.json', import.meta.url), 'utf8').replaceAll('{{LEAVER_ACCOUNT_ID}}', L);
    const scan = parseAutomationExport(raw, L, opts);
    expect(scan.rules.map((r) => r.hits.map((h) => `${h.kind}@${h.path}`))).toEqual([[
      'actor@actor.value',
      'owner@authorAccountId',
      'assigns@components[0].value.assignee.value',
      'condition@components[1].value.conditions[0].criteria[0].value',
    ]]);
    expect(scan.rules[0]?.state).toBe('DISABLED');
  });

  it('sample export: 2 actor rules, 1 assigns, 1 notifies; decoy rule ignored', () => {
    const scan = parseAutomationExport(sample(), L, { ...opts, source: 'DEMO' });
    expect(scan.ruleCount).toBe(5);
    expect(scan.rules.map((r) => `${r.ruleId}:${r.hits.map((h) => `${h.kind}@${h.path}`).join(',')}`)).toEqual([
      '910001:actor@actor.value',
      '910002:actor@actor.value',
      '910003:assigns@components[0].value.assignee.value',
      '910004:notifies@components[0].value.to[0].value',
    ]);
    expect(scan.rules.map((r) => r.scope)).toEqual(['10000', 'global', '10000', '10000']);
    const a = analyse(snap([], { automation: scan }));
    expect(a.findings.map((f) => `${f.ref.id}:${f.mode}`)).toEqual(['910001:BREAKS', '910002:BREAKS', '910003:MISROUTES', '910004:STALE']);
    expect(a.findings.every((f) => f.sources.includes('DEMO'))).toBe(true);
  });

  it('accepts a bare array; owner, condition and reference classification', () => {
    const rules = [
      { id: 'a', name: 'A', authorAccountId: L, state: 'DISABLED' },
      { id: 'b', name: 'B', trigger: { type: 'jql', value: { jql: `assignee = ${L}` } } },
      { id: 'c', name: 'C', description: `ask ${L}` },
      { id: 'd', name: 'D', actor: { value: 'someone-else' } },
    ];
    const scan = parseAutomationExport(rules, L, opts);
    expect(scan.rules.map((r) => `${r.ruleId}:${r.state}:${r.hits.map((h) => h.kind).join(',')}`)).toEqual(['a:DISABLED:owner', 'b:UNKNOWN:condition', 'c:UNKNOWN:references']);
  });

  it('malformed, unrecognised and oversized input give warnings, never throw', () => {
    expect(parseAutomationExport('{not json', L, opts).warnings[0]).toMatch(/not valid JSON/);
    expect(parseAutomationExport({ foo: 1 }, L, opts).warnings[0]).toMatch(/No rules found/);
    expect(parseAutomationExport('x'.repeat(100), L, { ...opts, maxBytes: 10 }).warnings[0]).toMatch(/larger than/);
  });

  it('deep nesting is cut at the depth cap without recursion', () => {
    let deep: unknown = L;
    for (let i = 0; i < MAX_DEPTH + 50; i++) deep = { x: deep };
    const scan = parseAutomationExport({ rules: [{ id: 'deep', name: 'Deep', body: deep, actor: { value: L } }] }, L, opts);
    expect(scan.rules[0]!.hits.map((h) => h.kind)).toEqual(['actor']);
    expect(scan.warnings.some((w) => /nested deeper/.test(w))).toBe(true);
  });

  it('re-upload shows which hits disappeared', () => {
    const before = parseAutomationExport(sample(), L, opts);
    const fixed = JSON.parse(sample());
    fixed.rules[0].actor.value = 'acc-leo';
    const after = parseAutomationExport(fixed, L, opts);
    const diff = compareScans(before, after);
    expect(diff.resolved).toEqual([{ ruleId: '910001', kind: 'actor' }]);
    expect(diff.remaining).toHaveLength(3);
  });

  it('manual steps name the rule, the field and the people', () => {
    const scan = parseAutomationExport(sample(), L, opts);
    const steps = manualSteps(scan.rules[0]!, 'actor', 'https://x.atlassian.net', 'Maya', 'Leo');
    expect(steps).toEqual([
      'Open flow "Auto-triage new payment incidents" (https://x.atlassian.net/jira/settings/automation#/rule/910001).',
      'Open ••• → Settings → Actor.', 'Change the actor from Maya to Leo.', 'Save.',
    ]);
  });
});
