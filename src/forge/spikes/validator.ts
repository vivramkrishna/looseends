// S11 spike: a workflow validator that blocks the transition unless the issue property
// looseends.verdict says READY. Logs the payload shape so the real gate (Phase 4) can rely on it.
import api, { route } from '@forge/api';

interface ValidatorPayload { issue?: { key?: string; id?: string }; [k: string]: unknown }

export async function handler(payload: ValidatorPayload) {
  console.log(`SPIKE_VALIDATOR payload keys=${Object.keys(payload ?? {}).join(',')} issue=${JSON.stringify(payload?.issue ?? null)}`);
  const key = payload?.issue?.key ?? payload?.issue?.id;
  if (!key) return { result: false, errorMessage: 'Loose Ends (spike): no issue in validator payload.' };
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${key}/properties/looseends.verdict`);
  const verdict = res.ok ? ((await res.json()) as { value?: { verdict?: string } }).value?.verdict : undefined;
  console.log(`SPIKE_VALIDATOR key=${key} status=${res.status} verdict=${verdict ?? '(none)'}`);
  if (verdict === 'READY') return { result: true };
  return { result: false, errorMessage: `Loose Ends: offboarding is not ready (verdict: ${verdict ?? 'no case linked'}). Open the case in Loose Ends.` };
}
