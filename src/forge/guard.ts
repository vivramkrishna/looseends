// Admin-only access (plan §21.1). The checker calls GET /rest/api/3/mypermissions?permissions=ADMINISTER
// as the user; it is injected so the guard is testable without Forge.

export class AccessDenied extends Error {
  constructor() { super('Only Jira administrators can use Loose Ends.'); }
}

export type AdminChecker = (accountId: string) => Promise<boolean>;

const TTL_MS = 5 * 60 * 1000;

export function cachedChecker(check: AdminChecker, now: () => number = Date.now): AdminChecker {
  const cache = new Map<string, { ok: boolean; at: number }>();
  return async (accountId) => {
    const hit = cache.get(accountId);
    if (hit && now() - hit.at < TTL_MS) return hit.ok;
    const ok = await check(accountId);
    cache.set(accountId, { ok, at: now() });
    return ok;
  };
}

export interface ResolverRequest<P = unknown> {
  payload: P;
  context: { accountId?: string };
}

/** Wrap a console resolver so it rejects anyone who is not a Jira admin, before doing anything. */
export function adminOnly<P, R>(check: AdminChecker, handler: (req: ResolverRequest<P>) => Promise<R>) {
  return async (req: ResolverRequest<P>): Promise<R | { error: string }> => {
    const id = req.context.accountId;
    if (!id || !(await check(id))) return { error: new AccessDenied().message };
    return handler(req);
  };
}
