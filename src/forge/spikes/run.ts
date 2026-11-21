// Executes Phase 0 probes against the site. Throwaway (see probes.ts).
import api, { assumeTrustedRoute } from '@forge/api';
import sql from '@forge/sql';
import { type Principal, type Probe, fillBody, fillPath, missingParams, redact, truncate } from './probes';

export interface ProbeResult {
  probe: string;
  spike: string;
  principal: Principal;
  status: number;
  ms: number;
  body: string;
  note?: string;
}

const client = (p: Principal) => (p === 'user' ? api.asUser() : api.asApp());

async function readBody(res: { text(): Promise<string> }): Promise<unknown> {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return text; }
}

function done(probe: Probe, principal: Principal, t0: number, status: number, body: unknown, note?: string): ProbeResult {
  const r: ProbeResult = {
    probe: probe.id, spike: probe.spike, principal, status, ms: Date.now() - t0,
    body: truncate(typeof body === 'string' ? body : JSON.stringify(redact(body), null, 1)),
  };
  if (note) r.note = note;
  console.log(`SPIKE ${JSON.stringify(r)}`);
  return r;
}

async function request(product: 'jira' | 'confluence', principal: Principal, method: string, path: string, body?: unknown) {
  const c = client(principal);
  const init: { method: string; headers: Record<string, string>; body?: string } = { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const route = assumeTrustedRoute(path);
  return product === 'jira' ? c.requestJira(route, init) : c.requestConfluence(route, init);
}

/** S5: v2 owner change needs the current title, status, body and version; record whether a version is created. */
async function pageOwner(probe: Probe, principal: Principal, params: Record<string, string>, t0: number) {
  const id = encodeURIComponent(params.pageId ?? '');
  const get = await request('confluence', principal, 'GET', `/wiki/api/v2/pages/${id}?body-format=storage`);
  const page = (await readBody(get)) as { title?: string; status?: string; version?: { number?: number }; body?: { storage?: { value?: string } }; ownerId?: string };
  if (!get.ok) return done(probe, principal, t0, get.status, page, 'GET failed');
  const before = { version: page.version?.number, ownerId: page.ownerId };
  const put = await request('confluence', principal, 'PUT', `/wiki/api/v2/pages/${id}`, {
    id: params.pageId, status: page.status ?? 'current', title: page.title, ownerId: params.to,
    body: { representation: 'storage', value: page.body?.storage?.value ?? '' },
    version: { number: (page.version?.number ?? 0) + 1, message: 'Owner changed by Loose Ends (spike)' },
  });
  const after = await readBody(put);
  return done(probe, principal, t0, put.status, { before, after }, 'compare version.number before/after');
}

export async function runProbe(probe: Probe, principal: Principal, paramsIn: Record<string, string>, me: string): Promise<ProbeResult> {
  const t0 = Date.now();
  const params: Record<string, string> = { ...paramsIn, who: paramsIn.who?.trim() || me };
  const missing = missingParams(probe, params);
  if (missing.length) return done(probe, principal, t0, 0, `missing params: ${missing.join(', ')}`);
  if (!probe.principals.includes(principal)) return done(probe, principal, t0, 0, `principal ${principal} not tried for this probe`);
  try {
    if (probe.id === 'w-page-owner') return await pageOwner(probe, principal, params, t0);
    if (probe.product === 'twg') {
      const userAri = `ari:cloud:identity::user/${params.who}`;
      const vars = probe.id === 'twg-custom' ? { k: params.queryKey, p: { userId: userAri } }
        : probe.id === 'twg-type' ? { t: params.typeName } : { u: userAri, p: params.pageAri };
      const res = await api.asUser().requestTeamworkGraph(probe.query ?? '', vars);
      return done(probe, principal, t0, res.status, await readBody(res));
    }
    const res = await request(probe.product, principal, probe.method ?? 'GET', fillPath(probe.path ?? '', params), probe.body === undefined ? undefined : fillBody(probe.body, params));
    return done(probe, principal, t0, res.status, res.status === 204 ? '(204 no content)' : await readBody(res));
  } catch (e) {
    return done(probe, principal, t0, -1, String(e instanceof Error ? `${e.name}: ${e.message}` : e));
  }
}

/** SQL module shape check: DDL, insert, select. */
export async function sqlProbe(): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  const step = async (name: string, f: () => Promise<unknown>) => {
    const t0 = Date.now();
    try { out[name] = { ok: true, ms: Date.now() - t0, result: await f() }; } catch (e) { out[name] = { ok: false, error: String(e) }; }
  };
  await step('ddl', () => sql.executeDDL('CREATE TABLE IF NOT EXISTS spike_probe (id INT AUTO_INCREMENT PRIMARY KEY, note VARCHAR(100), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)'));
  await step('insert', () => sql.prepare('INSERT INTO spike_probe (note) VALUES (?)').bindParams(`probe ${new Date().toISOString()}`).execute());
  await step('select', () => sql.executeRaw('SELECT COUNT(*) AS n, MAX(created_at) AS last FROM spike_probe'));
  console.log(`SPIKE_SQL ${JSON.stringify(out)}`);
  return out;
}
