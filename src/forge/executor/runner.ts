// Executor orchestration (plan §12.3–12.5). No Forge imports: adapters do the HTTP, this file
// enforces approval, idempotency, drift safety and read-back verification.
import type { ActionType, PlanItem } from '../../shared/types';

export type PrecheckResult =
  | { status: 'ok'; before?: unknown }
  | { status: 'already-done' }
  | { status: 'drifted'; now?: string }
  | { status: 'error'; message: string };

export interface Adapter {
  precheck(item: PlanItem): Promise<PrecheckResult>;
  /** May return facts about what it created (kept as `after`, e.g. a new task key). */
  apply(item: PlanItem): Promise<unknown>;
  verify(item: PlanItem): Promise<boolean>;
  undo?(item: PlanItem): Promise<void>;
  /** Shown when the read-back does not show the change yet (assist actions done by hand). */
  pendingMessage?: string;
}

export type Phase = 'precheck' | 'apply' | 'verify' | 'undo';

export interface ExecStore {
  /** True when an apply for this plan item was already recorded (unique key plan_item_id + phase). */
  hasApplied(itemId: string): Promise<boolean>;
  record(itemId: string, phase: Phase, ok: boolean, detail?: string): Promise<void>;
}

export interface RunOptions {
  verifyTries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const NO_WRITE: readonly ActionType[] = ['KEEP', 'NOT_NEEDED', 'MANUAL'];
/** Undo of these puts the leaver back as owner, which Jira refuses for inactive accounts (V7). */
export const UNDO_NEEDS_ACTIVE_LEAVER: readonly ActionType[] = ['FILTER_OWNER', 'DASHBOARD_OWNER', 'PROJECT_LEAD', 'COMPONENT_LEAD', 'ISSUE_ASSIGNEE', 'USER_FIELD', 'PAGE_OWNER'];

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A read-back that throws counts as "not verified" for this item only; it never aborts the batch. */
async function verifyWithRetry(adapter: Adapter, item: PlanItem, opts: RunOptions): Promise<{ ok: boolean; error?: string }> {
  const tries = opts.verifyTries ?? 3;
  const sleep = opts.sleep ?? realSleep;
  let error: string | undefined;
  for (let i = 0; i < tries; i++) {
    try {
      if (await adapter.verify(item)) return { ok: true };
      error = undefined;
    } catch (e) { error = String((e as Error).message ?? e); }
    if (i < tries - 1) await sleep(1000);
  }
  return error ? { ok: false, error } : { ok: false };
}

export async function executeItem(
  item: PlanItem, adapters: Partial<Record<ActionType, Adapter>>, store: ExecStore, opts: RunOptions = {},
): Promise<PlanItem> {
  if (item.state !== 'APPROVED') return item; // rule 3: no write without approval
  if (NO_WRITE.includes(item.action)) return item;
  const adapter = adapters[item.action];
  if (!adapter) return { ...item, state: 'FAILED', error: `No adapter for ${item.action}` };

  if (await store.hasApplied(item.id)) {
    // Idempotency (I-6): never apply twice; finish the verify that may have been interrupted.
    const v = await verifyWithRetry(adapter, item, opts);
    await store.record(item.id, 'verify', v.ok, v.error);
    return v.ok ? { ...item, state: 'VERIFIED', error: undefined } : { ...item, state: 'FAILED', error: adapter.pendingMessage ?? `Applied earlier but a fresh read does not show it${v.error ? ` (${v.error})` : ''}` };
  }

  let pre: PrecheckResult;
  try { pre = await adapter.precheck(item); } catch (e) { pre = { status: 'error', message: String((e as Error).message ?? e) }; }
  await store.record(item.id, 'precheck', pre.status === 'ok', pre.status);
  if (pre.status === 'already-done') return { ...item, state: 'SKIPPED', error: 'already done' };
  if (pre.status === 'drifted') return { ...item, state: 'SKIPPED', error: `changed by someone else since the scan${pre.now ? `: now ${pre.now}` : ''}` };
  if (pre.status === 'error') return { ...item, state: 'FAILED', error: pre.message };

  let applied = item;
  try {
    const after = await adapter.apply(item);
    if (after !== undefined) applied = { ...item, after };
  } catch (e) {
    await store.record(item.id, 'apply', false, String((e as Error).message ?? e));
    return { ...item, state: 'FAILED', error: String((e as Error).message ?? e) };
  }
  await store.record(item.id, 'apply', true, applied.after === undefined ? undefined : JSON.stringify(applied.after).slice(0, 500));
  const v = await verifyWithRetry(adapter, applied, opts);
  await store.record(item.id, 'verify', v.ok, v.error);
  const next: PlanItem = { ...applied, state: v.ok ? 'VERIFIED' : 'FAILED' };
  if (pre.before !== undefined) next.before = pre.before;
  if (!v.ok) next.error = adapter.pendingMessage ?? `The write went through but a fresh read does not show it yet${v.error ? ` (${v.error})` : ''}`;
  return next;
}

export interface BatchResult { items: PlanItem[]; done: boolean }

/** One client-driven step: approved items in order, at most `max` writes or `budgetMs`. */
export async function executeStep(
  items: PlanItem[], adapters: Partial<Record<ActionType, Adapter>>, store: ExecStore,
  opts: RunOptions & { max?: number; budgetMs?: number; now?: () => number } = {},
): Promise<BatchResult> {
  const now = opts.now ?? Date.now;
  const start = now();
  const max = opts.max ?? 10;
  const out = [...items].sort((a, b) => a.order - b.order);
  let n = 0;
  for (let i = 0; i < out.length; i++) {
    const it = out[i]!;
    if (it.state !== 'APPROVED' || NO_WRITE.includes(it.action)) continue;
    if (n >= max || now() - start > (opts.budgetMs ?? 12_000)) return { items: out, done: false };
    out[i] = await executeItem(it, adapters, store, opts);
    n++;
  }
  return { items: out, done: true };
}

export async function undoItem(
  item: PlanItem, adapters: Partial<Record<ActionType, Adapter>>, store: ExecStore, leaverActive: boolean,
): Promise<PlanItem> {
  if (item.state !== 'VERIFIED') return item;
  if (UNDO_NEEDS_ACTIVE_LEAVER.includes(item.action) && !leaverActive) {
    return { ...item, error: 'Not possible: the original owner is deactivated. Pick another owner instead.' };
  }
  const adapter = adapters[item.action];
  if (!adapter?.undo) return { ...item, error: 'This change cannot be undone automatically.' };
  await adapter.undo(item);
  const back = await adapter.precheck(item);
  await store.record(item.id, 'undo', back.status === 'ok', back.status);
  return back.status === 'ok' ? { ...item, state: 'UNDONE' } : { ...item, error: 'Undo sent but a fresh read does not show the original state' };
}

/** Page owner change must not change the page body (I-12). */
export function pageOwnerVerified(to: string, before: { bodyHash: string }, after: { ownerId?: string; bodyHash: string }): boolean {
  return after.ownerId === to && after.bodyHash === before.bodyHash;
}
