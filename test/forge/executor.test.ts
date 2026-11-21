import { describe, expect, it } from 'vitest';
import {
  executeItem, executeStep, pageOwnerVerified, undoItem, type Adapter, type ExecStore, type Phase,
} from '../../src/forge/executor/runner';
import { adminOnly, cachedChecker } from '../../src/forge/guard';
import type { PlanItem } from '../../src/shared/types';
import { L, ref } from '../helpers';

/** A fake site: one owner per object id, with call counters. */
function fakeSite(owners: Record<string, string>, opts: { lag?: number; failApply?: boolean } = {}) {
  const calls = { precheck: 0, apply: 0, verify: 0, undo: 0 };
  let lag = opts.lag ?? 0;
  const adapter: Adapter = {
    async precheck(item) {
      calls.precheck++;
      const now = owners[item.ref.id];
      if (now === item.to) return { status: 'already-done' };
      if (now !== item.from) return { status: 'drifted', now };
      return { status: 'ok', before: { owner: now } };
    },
    async apply(item) {
      calls.apply++;
      if (opts.failApply) throw new Error('403 Forbidden');
      owners[item.ref.id] = item.to!;
    },
    async verify(item) {
      calls.verify++;
      if (lag > 0) { lag--; return false; }
      return owners[item.ref.id] === item.to;
    },
    async undo(item) {
      calls.undo++;
      owners[item.ref.id] = item.from!;
    },
  };
  return { adapter, calls, owners };
}

function memStore(): ExecStore & { log: Array<[string, Phase, boolean]> } {
  const log: Array<[string, Phase, boolean]> = [];
  return {
    log,
    async hasApplied(id) { return log.some(([i, p, ok]) => i === id && p === 'apply' && ok); },
    async record(id, phase, ok) { log.push([id, phase, ok]); },
  };
}

const item = (id: string, extra: Partial<PlanItem> = {}): PlanItem => ({
  id: `item-${id}`, ref: ref('J1', id), action: 'FILTER_OWNER', from: L, to: 'acc-leo', order: 1, decidedBy: 'admin', state: 'APPROVED', ...extra,
});
const noSleep = { sleep: async () => {} };

describe('executor (§12)', () => {
  it('a read-back that throws fails that item only; the batch carries on (live bug, 21 Nov)', async () => {
    const site = fakeSite({ f1: L, f2: L });
    const throwing: Adapter = { ...site.adapter, async verify(i) { if (i.ref.id === 'f1') throw new Error('404 on /rest/api/3/filter/f1'); return site.adapter.verify(i); } };
    const res = await executeStep([item('f1'), item('f2', { id: 'item-f2', order: 2 })], { FILTER_OWNER: throwing }, memStore(), noSleep);
    expect(res.done).toBe(true);
    expect(res.items.map((i) => i.state)).toEqual(['FAILED', 'VERIFIED']);
    expect(res.items[0]!.error).toContain('404');
    expect(site.owners.f1).toBe('acc-leo'); // the write happened; only the read-back failed
  });

  it('apply then read-back verify', async () => {
    const site = fakeSite({ f1: L });
    const out = await executeItem(item('f1'), { FILTER_OWNER: site.adapter }, memStore(), noSleep);
    expect(out.state).toBe('VERIFIED');
    expect(out.before).toEqual({ owner: L });
  });

  it('refuses items that are not approved (rule 3)', async () => {
    const site = fakeSite({ f1: L });
    const out = await executeItem(item('f1', { state: 'PLANNED' }), { FILTER_OWNER: site.adapter }, memStore(), noSleep);
    expect(out.state).toBe('PLANNED');
    expect(site.calls.apply).toBe(0);
  });

  it('I-6: running twice applies at most once', async () => {
    const site = fakeSite({ f1: L });
    const store = memStore();
    const first = await executeItem(item('f1'), { FILTER_OWNER: site.adapter }, store, noSleep);
    await executeItem({ ...first, state: 'APPROVED' }, { FILTER_OWNER: site.adapter }, store, noSleep);
    expect(site.calls.apply).toBe(1);
  });

  it('I-7: drift skips without calling apply', async () => {
    const site = fakeSite({ f1: 'acc-priya' });
    const out = await executeItem(item('f1'), { FILTER_OWNER: site.adapter }, memStore(), noSleep);
    expect(out.state).toBe('SKIPPED');
    expect(out.error).toMatch(/changed by someone else/);
    expect(site.calls.apply).toBe(0);
  });

  it('already done is skipped, not rewritten', async () => {
    const site = fakeSite({ f1: 'acc-leo' });
    const out = await executeItem(item('f1'), { FILTER_OWNER: site.adapter }, memStore(), noSleep);
    expect(out).toMatchObject({ state: 'SKIPPED', error: 'already done' });
  });

  it('I-8: VERIFIED only after a successful read; retries cover eventual consistency', async () => {
    const lagging = fakeSite({ f1: L }, { lag: 2 });
    expect((await executeItem(item('f1'), { FILTER_OWNER: lagging.adapter }, memStore(), noSleep)).state).toBe('VERIFIED');
    const never = fakeSite({ f1: L }, { lag: 5 });
    const out = await executeItem(item('f1'), { FILTER_OWNER: never.adapter }, memStore(), noSleep);
    expect(out.state).toBe('FAILED');
    expect(never.calls.verify).toBe(3);
  });

  it('failed apply is FAILED with the reason', async () => {
    const site = fakeSite({ f1: L }, { failApply: true });
    expect(await executeItem(item('f1'), { FILTER_OWNER: site.adapter }, memStore(), noSleep)).toMatchObject({ state: 'FAILED', error: '403 Forbidden' });
  });

  it('a step takes at most 10 writes, in order, and resumes', async () => {
    const owners = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`f${i}`, L]));
    const site = fakeSite(owners);
    const items = Array.from({ length: 15 }, (_, i) => item(`f${i}`, { order: 15 - i }));
    const store = memStore();
    const s1 = await executeStep(items, { FILTER_OWNER: site.adapter }, store, noSleep);
    expect(s1.done).toBe(false);
    expect(s1.items.filter((i) => i.state === 'VERIFIED').map((i) => i.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const s2 = await executeStep(s1.items, { FILTER_OWNER: site.adapter }, store, noSleep);
    expect(s2.done).toBe(true);
    expect(s2.items.every((i) => i.state === 'VERIFIED')).toBe(true);
  });

  it('undo restores while the leaver is active, and refuses after deactivation', async () => {
    const site = fakeSite({ f1: L });
    const done = await executeItem(item('f1'), { FILTER_OWNER: site.adapter }, memStore(), noSleep);
    expect((await undoItem(done, { FILTER_OWNER: site.adapter }, memStore(), false)).error).toMatch(/deactivated/);
    const undone = await undoItem(done, { FILTER_OWNER: site.adapter }, memStore(), true);
    expect(undone.state).toBe('UNDONE');
    expect(site.owners.f1).toBe(L);
  });

  it('I-12: page owner change is verified only if the body is unchanged', () => {
    expect(pageOwnerVerified('leo', { bodyHash: 'h1' }, { ownerId: 'leo', bodyHash: 'h1' })).toBe(true);
    expect(pageOwnerVerified('leo', { bodyHash: 'h1' }, { ownerId: 'leo', bodyHash: 'h2' })).toBe(false);
    expect(pageOwnerVerified('leo', { bodyHash: 'h1' }, { ownerId: L, bodyHash: 'h1' })).toBe(false);
  });
});

describe('I-15: admin only', () => {
  it('rejects non-admins and anonymous callers before the handler runs', async () => {
    let ran = 0;
    const check = cachedChecker(async (id) => id === 'admin');
    const h = adminOnly(check, async () => { ran++; return { ok: true }; });
    expect(await h({ payload: {}, context: { accountId: 'user' } })).toEqual({ error: 'Only Jira administrators can use Loose Ends.' });
    expect(await h({ payload: {}, context: {} })).toHaveProperty('error');
    expect(ran).toBe(0);
    expect(await h({ payload: {}, context: { accountId: 'admin' } })).toEqual({ ok: true });
  });

  it('caches the permission check for 5 minutes', async () => {
    let calls = 0;
    let t = 0;
    const check = cachedChecker(async () => { calls++; return true; }, () => t);
    await check('a'); await check('a');
    t = 6 * 60 * 1000;
    await check('a');
    expect(calls).toBe(2);
  });
});
