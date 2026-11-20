// Cross-cutting invariants from plan §20.2 that are not covered next to their feature.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { allReasons, analyse, resolveFactRef, resolveSettings } from '../../src/engine';
import { appendAudit, purgeEntry, verifyChain, type AuditEntry } from '../../src/shared/audit';
import { DEMO_PROJECT_KEY, DEMO_SPACE_KEY } from '../../src/shared/brand';
import type { OwnedObject } from '../../src/shared/types';
import { activity, L, obj, person, ref, snap } from '../helpers';

const root = new URL('../../', import.meta.url).pathname;
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

const leo = person('acc-leo', 'Leo');
const priya = person('acc-priya', 'Priya');

function arbObjects() {
  const owner = fc.constantFrom(L, leo.accountId, priya.accountId);
  return fc.array(fc.oneof(
    fc.record({ id: fc.integer({ min: 0, max: 30 }), o: owner, shared: fc.boolean() }).map(({ id, o, shared }) =>
      obj('J1', `f${id}`, { ownerId: o, shares: shared ? [{ type: 'project', id: 'PAY' }] : [], projectKey: 'PAY' })),
    fc.record({ id: fc.integer({ min: 0, max: 30 }), lead: owner, dflt: fc.boolean() }).map(({ id, lead, dflt }) =>
      obj('J8', `c${id}`, { leadId: lead, defaultAssigneeIsLead: dflt, projectKey: 'PAY', componentId: `c${id}` })),
    fc.record({ id: fc.integer({ min: 0, max: 30 }), lock: fc.boolean(), co: fc.boolean() }).map(({ id, lock, co }) =>
      obj('C1', `p${id}`, { ownerId: L, spaceKey: 'OPS', contributors: co ? [L, leo.accountId] : [L], restriction: { read: [], update: lock ? [{ kind: 'user', id: L }] : [] } })),
    fc.record({ id: fc.integer({ min: 0, max: 30 }), c: fc.integer({ min: 0, max: 4 }) }).map(({ id, c }) =>
      obj('J9', `I-${id}`, { assigneeId: L, statusCategory: 'new', projectKey: 'PAY', commenters: c ? { [priya.accountId]: c } : {} })),
    fc.record({ id: fc.integer({ min: 0, max: 30 }), f: fc.integer({ min: 0, max: 30 }) }).map(({ id, f }) =>
      obj('J3', `d${id}`, { ownerId: priya.accountId, uses: [ref('J1', `f${f}`)] })),
  ), { maxLength: 40 });
}

function world(objects: OwnedObject[]) {
  return snap(objects, {
    others: [leo, priya],
    projectMembers: { PAY: [leo.accountId] },
    activity: { [L]: activity(L, { teams: ['t'] }), [leo.accountId]: activity(leo.accountId, { teams: ['t'], spacesEdited90d: { OPS: 2 } }), [priya.accountId]: activity(priya.accountId, { projectIssues90d: { PAY: 4 } }) },
  });
}

describe('invariants (§20.2)', () => {
  it('I-4: every factRef resolves to a fact in the snapshot', () => {
    fc.assert(fc.property(arbObjects(), (objects) => {
      const s = world(objects);
      const st = { caseId: 'c', managerId: priya.accountId };
      const settings = resolveSettings({ defaultSuccessor: leo.accountId });
      const a = analyse(s, settings, st);
      return allReasons(a).every((r) => r.factRef === undefined || resolveFactRef(r.factRef, s, st, settings) !== undefined);
    }), { numRuns: 150 });
  });

  it('I-5: same input gives byte-identical output, whatever the input order', () => {
    fc.assert(fc.property(arbObjects(), fc.integer(), (objects, seed) => {
      const shuffled = [...objects].sort((a, b) => ((a.ref.id.length * 31 + seed) % 7) - ((b.ref.id.length * 31 + seed) % 7));
      return JSON.stringify(analyse(world(objects))) === JSON.stringify(analyse(world(shuffled)));
    }), { numRuns: 100 });
  });

  it('I-3: adding a finding never lowers the headline count or the max tier', () => {
    fc.assert(fc.property(arbObjects(), (objects) => {
      const a = analyse(world(objects));
      const b = analyse(world([...objects, obj('J7', 'NEW', { leadId: L, defaultAssigneeIsLead: true, recentInflow90d: 200 })]));
      const maxSev = (x: typeof a) => Math.max(0, ...x.findings.map((f) => f.severity));
      return b.headline.total >= a.headline.total && maxSev(b) >= maxSev(a);
    }), { numRuns: 100 });
  });

  it('I-13: no file in src/engine or src/shared imports @forge/*', () => {
    const offenders = [...files(join(root, 'src/engine')), ...files(join(root, 'src/shared'))]
      .filter((f) => /from ['"]@forge\//.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('I-14: manifest has no external permissions and no llm module', () => {
    const m = parseYaml(readFileSync(join(root, 'manifest.yml'), 'utf8'));
    expect(m.permissions.external).toBeUndefined();
    expect(Object.keys(m.modules).filter((k) => /llm/i.test(k))).toEqual([]);
  });

  it('I-16: no demo keys, seeded titles or bench ids in src/engine', () => {
    const banned = [DEMO_SPACE_KEY, DEMO_PROJECT_KEY, 'Payments incident runbook', 'On-call rota', 'Vendor contracts', 'bench-org-', 'holdout'];
    const hits = files(join(root, 'src/engine')).flatMap((f) => {
      const text = readFileSync(f, 'utf8');
      return banned.filter((b) => text.includes(b)).map((b) => `${f}: ${b}`);
    });
    expect(hits).toEqual([]);
  });

  it('I-17: an appended chain verifies; changing any entry breaks it at that seq', () => {
    fc.assert(fc.property(fc.array(fc.record({ type: fc.constantFrom('scan', 'approve', 'apply', 'undo'), n: fc.integer() }), { minLength: 1, maxLength: 25 }), fc.nat(), (inputs, pick) => {
      const chain: AuditEntry[] = [];
      for (const [i, x] of inputs.entries()) chain.push(appendAudit(chain[chain.length - 1], { at: `t${i}`, actor: 'admin', caseId: 'c', type: x.type, payload: { n: x.n } }));
      if (!verifyChain(chain).ok) return false;
      const k = pick % chain.length;
      const tampered = chain.map((e, i) => (i === k ? { ...e, payload: { n: (e.payload as { n: number }).n + 1 } } : e));
      const res = verifyChain(tampered);
      const actorFlip = verifyChain(chain.map((e, i) => (i === k ? { ...e, actor: 'mallory' } : e)));
      return !res.ok && res.brokenAt === k + 1 && !actorFlip.ok && actorFlip.brokenAt === k + 1;
    }), { numRuns: 100 });
  });

  it('I-17: purging a payload keeps the chain intact', () => {
    const chain: AuditEntry[] = [];
    for (let i = 0; i < 5; i++) chain.push(appendAudit(chain[i - 1], { at: `t${i}`, actor: 'a', type: 'apply', payload: { secret: `title ${i}` } }));
    const purged = chain.map((e, i) => (i === 2 ? purgeEntry(e) : e));
    expect(verifyChain(purged)).toEqual({ ok: true, count: 5 });
  });

  it('big payloads are capped at 2 KB', () => {
    const e = appendAudit(undefined, { at: 't', actor: 'a', type: 'x', payload: { big: 'y'.repeat(5000) } });
    expect(JSON.stringify(e.payload).length).toBeLessThan(2048);
    expect(verifyChain([e]).ok).toBe(true);
  });
});
