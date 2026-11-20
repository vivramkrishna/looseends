// Hash-chained audit log (plan §12.8). The payload is hashed separately so a purge can drop the
// payload and keep the chain verifiable (plan §14.3; see DECISIONS.md D-008).
import { canonicalJson } from './canonical';
import { sha256 } from './hash';

const byteLength = (s: string) => new TextEncoder().encode(s).length;

export const GENESIS_HASH = '0'.repeat(64);
export const MAX_PAYLOAD_BYTES = 2048;

export interface AuditInput {
  at: string;
  actor: string;
  caseId?: string;
  type: string;
  payload: unknown;
}

export interface AuditEntry extends AuditInput {
  seq: number;
  payloadHash: string;
  prevHash: string;
  hash: string;
}

export function capPayload(payload: unknown): unknown {
  const text = canonicalJson(payload);
  if (byteLength(text) <= MAX_PAYLOAD_BYTES) return payload;
  return { truncated: true, bytes: byteLength(text), head: text.slice(0, 512) };
}

function entryHash(e: Omit<AuditEntry, 'hash' | 'payload'>): string {
  const { prevHash, ...rest } = e;
  return sha256(prevHash + canonicalJson(rest));
}

export function appendAudit(prev: AuditEntry | undefined, input: AuditInput): AuditEntry {
  const payload = capPayload(input.payload);
  const base = {
    seq: (prev?.seq ?? 0) + 1,
    at: input.at,
    actor: input.actor,
    ...(input.caseId !== undefined ? { caseId: input.caseId } : {}),
    type: input.type,
    payloadHash: sha256(canonicalJson(payload)),
    prevHash: prev?.hash ?? GENESIS_HASH,
  };
  return { ...base, payload, hash: entryHash(base) };
}

export const PURGED = Object.freeze({ purged: true });

export function isPurged(payload: unknown): boolean {
  return canonicalJson(payload) === canonicalJson(PURGED);
}

export function purgeEntry(e: AuditEntry): AuditEntry {
  return { ...e, payload: { ...PURGED } };
}

export type ChainCheck = { ok: true; count: number } | { ok: false; brokenAt: number; why: string };

export function verifyChain(entries: AuditEntry[]): ChainCheck {
  let prevHash = GENESIS_HASH;
  let prevSeq = 0;
  for (const e of [...entries].sort((a, b) => a.seq - b.seq)) {
    if (e.seq !== prevSeq + 1) return { ok: false, brokenAt: e.seq, why: 'sequence gap' };
    if (e.prevHash !== prevHash) return { ok: false, brokenAt: e.seq, why: 'previous hash does not match' };
    if (!isPurged(e.payload) && sha256(canonicalJson(e.payload)) !== e.payloadHash) return { ok: false, brokenAt: e.seq, why: 'payload changed' };
    const { hash, payload: _payload, ...rest } = e;
    if (entryHash(rest) !== hash) return { ok: false, brokenAt: e.seq, why: 'entry changed' };
    prevHash = hash;
    prevSeq = e.seq;
  }
  return { ok: true, count: entries.length };
}
