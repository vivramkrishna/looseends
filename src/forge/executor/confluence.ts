// Confluence action adapters (plan §12.1) with the shapes proven in spikes S5/S6:
// - PAGE_OWNER: v2 PUT with the unchanged title/status/body and version+1 (V4); verified by ownerId and an
//   unchanged body hash (I-12).
// - PAGE_RESTRICTION_ADD: Confluence refuses any restriction write that leaves the caller out, so the new set
//   is current users + successor + the admin running it (D-023). Runs as the admin (asUser).
// - SPACE_ADMIN_ADD: no working API (D-024). The admin adds it by hand from the deep link; Execute only verifies.
import type { ActionType, PlanItem } from '../../shared/types';
import { sha256 } from '../../shared/hash';
import { principalsOf } from '../collectors/confluence';
import { type Http, HttpError, p } from '../http';
import { type Adapter, pageOwnerVerified, type PrecheckResult } from './runner';

interface V2PageBody { id: string; title: string; status?: string; ownerId?: string | null; version?: { number?: number }; body?: { storage?: { value?: string } } }
type Op = 'read' | 'update';
interface Sets { read: { users: string[]; groups: string[] }; update: { users: string[]; groups: string[] } }

const uniq = (xs: string[]) => [...new Set(xs)];

export function confluenceAdapters(http: Http, actorId: string): Partial<Record<ActionType, Adapter>> {
  // Body hash per plan item, taken at precheck: the owner change must not alter the page body (I-12).
  const bodyHash = new Map<string, string>();
  const getPage = (id: string) => http.json<V2PageBody>('confluence', 'GET', p`/wiki/api/v2/pages/${id}?body-format=storage`);
  const putOwner = async (id: string, to: string, message: string) => {
    const page = await getPage(id);
    await http.json('confluence', 'PUT', p`/wiki/api/v2/pages/${id}`, {
      id, status: page.status ?? 'current', title: page.title, ownerId: to,
      body: { representation: 'storage', value: page.body?.storage?.value ?? '' },
      version: { number: (page.version?.number ?? 0) + 1, message },
    });
  };

  const pageOwner: Adapter = {
    async precheck(item): Promise<PrecheckResult> {
      let page: V2PageBody;
      try { page = await getPage(item.ref.id); } catch (e) {
        if (e instanceof HttpError && e.missing) return { status: 'error', message: 'the page no longer exists or is restricted from you' };
        throw e;
      }
      if (page.ownerId === item.to) return { status: 'already-done' };
      if (page.ownerId !== item.from) return { status: 'drifted', now: page.ownerId ?? 'nobody' };
      bodyHash.set(item.id, sha256(page.body?.storage?.value ?? ''));
      return { status: 'ok', before: { accountId: page.ownerId, version: page.version?.number } };
    },
    apply: (item) => putOwner(item.ref.id, item.to!, 'Owner changed by Loose Ends'),
    async verify(item) {
      const page = await getPage(item.ref.id);
      const after = { ownerId: page.ownerId ?? undefined, bodyHash: sha256(page.body?.storage?.value ?? '') } as { ownerId?: string; bodyHash: string };
      const before = bodyHash.get(item.id);
      return before ? pageOwnerVerified(item.to!, { bodyHash: before }, after) : after.ownerId === item.to;
    },
    undo: (item) => putOwner(item.ref.id, item.from!, 'Owner restored by Loose Ends (undo)'),
  };

  const readSets = async (id: string): Promise<Sets> => {
    const r = await http.json<{ read?: never; update?: never }>('confluence', 'GET', p`/wiki/rest/api/content/${id}/restriction/byOperation`);
    const split = (op: Op) => {
      const ps = principalsOf(r[op]);
      return { users: ps.filter((x) => x.kind === 'user').map((x) => x.id), groups: ps.filter((x) => x.kind === 'group').map((x) => x.id) };
    };
    return { read: split('read'), update: split('update') };
  };
  const writeSets = async (id: string, sets: Sets) => {
    // PUT replaces all restrictions, so both operations are always sent.
    await http.json('confluence', 'PUT', p`/wiki/rest/api/content/${id}/restriction`, (['read', 'update'] as const).map((op) => ({
      operation: op,
      restrictions: {
        user: sets[op].users.map((accountId) => ({ type: 'known', accountId })),
        group: sets[op].groups.map((g) => (/^[0-9a-f-]{36}$/i.test(g) ? { type: 'group', id: g } : { type: 'group', name: g })),
      },
    })));
  };
  const opOf = (item: PlanItem): Op => (item.detail === 'read' ? 'read' : 'update');

  const restriction: Adapter = {
    async precheck(item) {
      const sets = await readSets(item.ref.id);
      const cur = sets[opOf(item)];
      if (cur.users.includes(item.to!)) return { status: 'already-done' };
      if (!cur.users.includes(item.from!)) return { status: 'drifted', now: cur.users.length ? 'other people' : 'nobody (restriction removed)' };
      return { status: 'ok', before: sets };
    },
    async apply(item) {
      const sets = await readSets(item.ref.id);
      const op = opOf(item);
      sets[op].users = uniq([...sets[op].users, item.to!, actorId]);
      await writeSets(item.ref.id, sets);
    },
    async verify(item) {
      return (await readSets(item.ref.id))[opOf(item)].users.includes(item.to!);
    },
    async undo(item) {
      // The admin stays in (Confluence refuses a write that removes the caller); only the successor is removed.
      const sets = await readSets(item.ref.id);
      const op = opOf(item);
      sets[op].users = sets[op].users.filter((u) => u !== item.to);
      await writeSets(item.ref.id, sets);
    },
  };

  const spaceAdmins = async (key: string) => {
    const found = await http.json<{ results?: Array<{ id: string }> }>('confluence', 'GET', p`/wiki/api/v2/spaces?keys=${key}`);
    const id = found.results?.[0]?.id;
    if (!id) throw new Error(`space ${key} not found`);
    const users: string[] = [];
    let next: string | undefined = p`/wiki/api/v2/spaces/${id}/permissions?limit=250`;
    for (let n = 0; next && n < 8; n++) {
      const page: { results?: Array<{ principal?: { type?: string; id?: string }; operation?: { key?: string; targetType?: string } }>; _links?: { next?: string } } = await http.json('confluence', 'GET', next);
      for (const perm of page.results ?? []) {
        if (perm.operation?.key === 'administer' && perm.operation.targetType === 'space' && perm.principal?.type === 'user' && perm.principal.id) users.push(perm.principal.id);
      }
      next = page._links?.next;
      if (next && !next.startsWith('/wiki')) next = `/wiki${next}`;
    }
    return users;
  };

  const spaceAdmin: Adapter = {
    async precheck(item) {
      return (await spaceAdmins(item.ref.id)).includes(item.to!) ? { status: 'already-done' } : { status: 'ok' };
    },
    async apply() { /* done by hand from the deep link (D-024) */ },
    async verify(item) { return (await spaceAdmins(item.ref.id)).includes(item.to!); },
    pendingMessage: 'Not done yet: add them as space admin in Space settings → Permissions (link on the row), then press Retry failed.',
  };

  return { PAGE_OWNER: pageOwner, PAGE_RESTRICTION_ADD: restriction, SPACE_ADMIN_ADD: spaceAdmin };
}
