// Console resolver. Phase 0: spike endpoints only; the case/scan/plan resolvers replace them in Phase 2.
import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';
import { adminOnly, cachedChecker, type ResolverRequest } from '../guard';
import { READ_PROBES, WRITE_PROBES, probeById, type Principal } from '../spikes/probes';
import { runProbe, sqlProbe } from '../spikes/run';

const isAdmin = cachedChecker(async () => {
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  if (!res.ok) return false;
  const body = (await res.json()) as { permissions?: { ADMINISTER?: { havePermission?: boolean } } };
  return body.permissions?.ADMINISTER?.havePermission === true;
});

const resolver = new Resolver();

// The Forge resolver request type is wider than ours; we only read payload and context.accountId.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const def = <P, R>(key: string, h: (req: ResolverRequest<P>) => Promise<R>) => resolver.define(key, adminOnly(isAdmin, h) as any);

def('spike.list', async () => ({
  read: READ_PROBES.map(({ id, spike, title, product, principals, params }) => ({ id, spike, title, product, principals, params: params ?? [] })),
  write: WRITE_PROBES.map(({ id, spike, title, product, principals, params }) => ({ id, spike, title, product, principals, params: params ?? [] })),
}));

def<{ id: string; principal: Principal; params: Record<string, string>; confirm?: boolean }, unknown>('spike.run', async ({ payload, context }) => {
  const probe = probeById(payload.id);
  if (!probe) return { error: `unknown probe ${payload.id}` };
  if (probe.write && payload.confirm !== true) return { error: 'write probes need confirm: true' };
  return runProbe(probe, payload.principal, payload.params ?? {}, context.accountId ?? '');
});

def('spike.sql', async () => sqlProbe());

/** S8: how long a resolver may run, and how stable a client-driven loop of short calls is. */
def<{ ms: number }, unknown>('spike.sleep', async ({ payload }) => {
  const t0 = Date.now();
  await new Promise((r) => setTimeout(r, Math.min(Math.max(payload.ms ?? 0, 0), 30_000)));
  return { slept: Date.now() - t0 };
});

export const handler = resolver.getDefinitions();
