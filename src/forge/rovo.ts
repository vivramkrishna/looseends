// Rovo action handlers (plan §17). Thin: input parsing and wiring; the logic is rovo-core.ts.
import { caseStatus, departureImpact, type RovoDeps, suggestSuccessor } from './rovo-core';
import { graph, http, isJiraAdmin, repo } from './platform';
import { GUIDE_ROVO } from './guide';

type ActionEvent = Record<string, unknown> & { payload?: Record<string, unknown>; context?: { accountId?: string; siteUrl?: string }; principal?: { accountId?: string } };

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 500) : undefined);

async function deps(ev: ActionEvent): Promise<RovoDeps> {
  await repo.migrate();
  const info = await http.json<{ baseUrl?: string }>('jira', 'GET', '/rest/api/3/serverInfo');
  return {
    http, repo, graph, isAdmin: isJiraAdmin,
    actor: ev.context?.accountId ?? ev.principal?.accountId ?? 'rovo',
    siteUrl: info.baseUrl ?? ev.context?.siteUrl ?? '',
  };
}

/** Inputs arrive at the top level of the event (or under `payload` in some contexts). */
const input = (ev: ActionEvent) => ({ ...(ev.payload ?? {}), ...ev });

async function safe<T>(name: string, f: () => Promise<T>) {
  try {
    const out = await f();
    await repo.setKv(GUIDE_ROVO, { at: new Date().toISOString() }).catch(() => undefined); // judge guide marker
    return out;
  } catch (e) {
    console.error(`rovo ${name} failed`, e);
    return { error: `Loose Ends could not answer (${e instanceof Error ? e.message : String(e)}).` };
  }
}

export const impact = async (ev: ActionEvent) => safe('impact', async () => departureImpact(await deps(ev), { person: str(input(ev).person) ?? '' }));
export const status = async (ev: ActionEvent) => safe('status', async () => {
  const i = input(ev);
  return caseStatus(await deps(ev), { ...(str(i.person) ? { person: str(i.person)! } : {}), ...(str(i.issueKey) ? { issueKey: str(i.issueKey)! } : {}) });
});
export const successor = async (ev: ActionEvent) => safe('successor', async () => {
  const i = input(ev);
  return suggestSuccessor(await deps(ev), { objectUrl: str(i.objectUrl) ?? '', person: str(i.person) ?? '' });
});
