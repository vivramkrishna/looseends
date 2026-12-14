// Deactivation gate: a workflow validator that blocks the transition unless the linked case is
// READY (or an admin overrode the gate with a reason). The issue property the case service writes only points to
// the case; the verdict and any override come from the app's own storage (see trustedGate). One REST read plus one
// storage read, well inside the validator's time limit.
import api, { route } from '@forge/api';
import { PRODUCT_NAME, VERDICT_PROPERTY_KEY } from '../shared/brand';
import type { VerdictProperty } from './service';
import { GUIDE_GATE } from './guide';
import { repo } from './platform';
import type { GateOverride } from './service';
import type { Repo } from './store/repo';

interface ValidatorPayload { issue?: { key?: string; id?: string }; [k: string]: unknown }
export type GateResult = { result: true } | { result: false; errorMessage: string };

export function gateDecision(prop: Partial<VerdictProperty> | undefined): GateResult {
  if (!prop?.verdict) {
    return { result: false, errorMessage: `${PRODUCT_NAME}: no offboarding case is linked to this ticket. Start one from the ${PRODUCT_NAME} panel on this ticket.` };
  }
  if (prop.verdict === 'READY' || prop.override) return { result: true };
  const who = prop.name ? ` ${prop.name}` : '';
  const parts: string[] = [];
  if (prop.open) parts.push(`${prop.open} item(s) still break, lock, go dark or misroute`);
  if (prop.unchecked) parts.push(`${prop.unchecked} check(s) not done`);
  if (prop.checklist) parts.push(`${prop.checklist} checklist item(s) not ticked`);
  if (parts.length === 0) parts.push(`verdict is ${prop.verdict.replace('_', ' ').toLowerCase()}`);
  return { result: false, errorMessage: `${PRODUCT_NAME}: not ready to deactivate${who}: ${parts.join(', ')}. Open the ${PRODUCT_NAME} panel on this ticket.` };
}

/**
 * Anyone who can edit the ticket can also write its issue properties, so the property is only a pointer to the case.
 * The verdict and any override come from the app's own storage, which users can't write (THREAT-MODEL T1).
 * The property's counts are used for the message only.
 */
export async function trustedGate(prop: Partial<VerdictProperty> | undefined, key: string, store: Pick<Repo, 'getCase' | 'getKv'>): Promise<GateResult> {
  if (!prop?.verdict) return gateDecision(undefined);
  const c = prop.caseId ? await store.getCase(prop.caseId) : undefined;
  if (!c || c.deletedAt || !c.ticketKey || c.ticketKey.toUpperCase() !== key.toUpperCase()) {
    return { result: false, errorMessage: `${PRODUCT_NAME}: the verdict on this ticket doesn't match a ${PRODUCT_NAME} case. Open the ${PRODUCT_NAME} panel on this ticket to publish it again.` };
  }
  const override = await store.getKv<GateOverride>(`override:${c.id}`);
  const { override: _ignored, ...counts } = prop;
  return gateDecision({ ...counts, verdict: c.verdict ?? 'CANNOT_DETERMINE', name: c.leaverName, ...(override ? { override } : {}) });
}

export async function handler(payload: ValidatorPayload): Promise<GateResult> {
  const key = payload?.issue?.key ?? payload?.issue?.id;
  if (!key) return { result: false, errorMessage: `${PRODUCT_NAME}: no work item in the validator call.` };
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${key}/properties/${VERDICT_PROPERTY_KEY}`);
  const prop = res.ok ? ((await res.json()) as { value?: Partial<VerdictProperty> }).value : undefined;
  const out = await trustedGate(prop, String(key), repo);
  console.log(`gate ${key}: ${out.result ? 'allowed' : 'blocked'} (verdict ${prop?.verdict ?? 'none'}${prop?.override ? ', overridden' : ''})`);
  // Judge guide marker (best effort, capped): never changes or delays the decision by more than a moment.
  if (prop?.verdict) {
    const mark = repo.setKv(GUIDE_GATE, { at: new Date().toISOString(), key: String(key), blocked: !out.result }).catch(() => undefined);
    await Promise.race([mark, new Promise((r) => setTimeout(r, 700))]);
  }
  return out;
}
