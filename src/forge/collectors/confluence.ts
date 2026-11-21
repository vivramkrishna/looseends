// Confluence + graph collectors (plan §11.3, §15): graph context, C1 candidates, page facts (C1, C2, C3,
// C5, C6, C8), C4 space admins, C7 tasks. Graph first, REST second, never silently: graph page ownership
// is only a candidate until REST ownerId confirms it (D-026).
import type { OwnedObject, Principal } from '../../shared/types';
import { DEFAULT_RUNBOOK_LABELS, isRunbook } from '../../engine/util';
import { HttpError, p } from '../http';
import { PERSISTED_QUERIES } from '../twg/queries';
import { accountIdOf, GraphError, pageIdOf, userAri } from '../twg/client';
import type { Collector, CollectCtx, CoverageDelta, JobOutput } from './types';

export const CONFLUENCE_CAPS = { candidates: 2000, contributorPages: 300, spaces: 50, tasks: 100, pagesPerStep: 5, boards: 200 } as const;
/** Pages with at least this many children get their contributors checked (C6), as do runbook-like pages. */
export const C6_MIN_CHILDREN = 2;

const wiki = (ctx: CollectCtx) => `${ctx.siteUrl.replace(/\/$/, '')}/wiki`;
const hasConfluence = async (ctx: CollectCtx) => (await ctx.repo.getMeta<boolean>(ctx.caseId, 'confluence')) === true;

/** Personal space key: `~` + accountId without `:` and `-` (VERIFY-LOG C5). */
export const personalSpaceKey = (accountId: string) => `~${accountId.replace(/[:-]/g, '')}`;

/**
 * Graph context: pages the leaver owns (+ co-authors) and teammates. Failure is a coverage note
 * ("Graph unavailable"), never a scan failure.
 */
export const collectGraph: Collector = async (ctx) => {
  if (!ctx.graph) {
    return { meta: { 'graph:status': { ok: false, reason: 'graph client not configured' } }, coverage: [{ surface: 'X1', found: 0, scanned: 0, status: 'skipped', reason: 'Graph unavailable: suggestions use Jira and Confluence history only', source: 'GRAPH' }] };
  }
  const params = { userId: userAri(ctx.leaverId) };
  const pages: Record<string, string[]> = {};
  const teams: Record<string, string[]> = {};
  const notes: string[] = [];
  try {
    if (await hasConfluence(ctx)) {
      const owned = await ctx.graph.custom('owned_pages', PERSISTED_QUERIES.ownedPages, params);
      for (const r of owned.rows) { const id = r.p ? pageIdOf(r.p) : undefined; if (id) pages[id] ??= []; }
      const co = await ctx.graph.custom('owned_pages_coauthors', PERSISTED_QUERIES.ownedPagesCoauthors, params);
      for (const r of co.rows) {
        const id = r.p ? pageIdOf(r.p) : undefined;
        const who = r.c ? accountIdOf(r.c) : undefined;
        if (!id) continue;
        pages[id] ??= [];
        if (who && !pages[id]!.includes(who)) pages[id]!.push(who);
      }
      if (owned.truncated || co.truncated) notes.push('graph returned only the first 25 rows; the rest come from search');
    }
    // Rows are (team the leaver is in, member of that team); the leaver is in every returned team.
    const mates = await ctx.graph.custom('teammates', PERSISTED_QUERIES.teammates, params);
    for (const r of mates.rows) {
      const who = r.m ? accountIdOf(r.m) : undefined;
      if (!r.t) continue;
      for (const id of [ctx.leaverId, ...(who ? [who] : [])]) {
        const list = (teams[id] ??= []);
        if (!list.includes(r.t)) list.push(r.t);
      }
    }
    const teamCount = new Set(Object.values(teams).flat()).size;
    return {
      meta: { 'graph:status': { ok: true, ...(notes.length ? { reason: notes.join('; ') } : {}) }, 'graph:pages': pages, 'graph:teams': teams },
      coverage: [{ surface: 'X1', found: teamCount, scanned: teamCount, source: 'GRAPH', ...(notes.length ? { reason: notes.join('; ') } : {}) }],
    };
  } catch (e) {
    const reason = `Graph unavailable (${e instanceof GraphError ? e.message : String(e)}): suggestions use Jira and Confluence history only`;
    return { meta: { 'graph:status': { ok: false, reason } }, coverage: [{ surface: 'X1', found: 0, scanned: 0, status: 'skipped', reason, source: 'GRAPH' }] };
  }
};

interface SearchPage { results?: Array<{ content?: { id?: string; type?: string } }>; size?: number; totalSize?: number; _links?: { next?: string } }

/** C1/C8 candidates: CQL for pages the leaver created or edited, then pages that mention them. */
export const collectPageCandidates: Collector = async (ctx, cursor) => {
  if (!(await hasConfluence(ctx))) return {};
  const c = (cursor as { phase: 'own' | 'mention'; start: number } | undefined) ?? { phase: 'own', start: 0 };
  const id = ctx.leaverId.replace(/"/g, '');
  const cql = c.phase === 'own' ? `(creator = "${id}" OR contributor = "${id}") AND type = page` : `mention = "${id}" AND type = page`;
  const page = await ctx.http.json<SearchPage>('confluence', 'GET', `/wiki/rest/api/search?cql=${encodeURIComponent(cql)}&limit=50&start=${c.start}`);
  const ids = (page.results ?? []).map((r) => r.content?.id).filter((x): x is string => !!x);
  const key = c.phase === 'own' ? 'c1:cand' : 'c8:cand';
  const prev = (await ctx.repo.getMeta<string[]>(ctx.caseId, key)) ?? [];
  const all = [...new Set([...prev, ...ids])];
  const out: JobOutput = { meta: { [key]: all } };
  const more = !!page._links?.next && ids.length > 0 && c.start + ids.length < CONFLUENCE_CAPS.candidates;
  if (more) out.next = { phase: c.phase, start: c.start + ids.length };
  else if (c.phase === 'own') {
    if (page._links?.next) out.coverage = [{ surface: 'C1', found: 0, scanned: 0, status: 'partial', reason: `checked the first ${CONFLUENCE_CAPS.candidates} pages the person created or edited` }];
    out.next = { phase: 'mention', start: 0 };
  }
  return out;
};

interface V2Page { id: string; title: string; ownerId?: string | null; authorId?: string; spaceId?: string; parentId?: string | null; status?: string; _links?: { webui?: string; base?: string } }
interface V2Space { id: string; key: string; name: string; type?: string; spaceOwnerId?: string | null; homepageId?: string | null }
interface Restriction { restrictions?: { user?: { results?: Array<{ accountId?: string }> }; group?: { results?: Array<{ id?: string; name?: string }> } } }

export async function spaceOf(ctx: CollectCtx, spaceId: string): Promise<V2Space | undefined> {
  const k = `space:${spaceId}`;
  const cached = await ctx.repo.getMeta<V2Space>(ctx.caseId, k);
  if (cached) return cached;
  try {
    const s = await ctx.http.json<V2Space>('confluence', 'GET', p`/wiki/api/v2/spaces/${spaceId}`);
    const slim: V2Space = { id: String(s.id), key: s.key, name: s.name, ...(s.type ? { type: s.type } : {}), ...(s.spaceOwnerId ? { spaceOwnerId: s.spaceOwnerId } : {}), ...(s.homepageId ? { homepageId: String(s.homepageId) } : {}) };
    await ctx.repo.putMeta(ctx.caseId, k, slim);
    return slim;
  } catch (e) {
    if (e instanceof HttpError && (e.denied || e.missing)) return undefined;
    throw e;
  }
}

export function principalsOf(r: Restriction | undefined): Principal[] {
  const users = (r?.restrictions?.user?.results ?? []).map((u) => u.accountId).filter((x): x is string => !!x).map((id) => ({ kind: 'user' as const, id }));
  const groups = (r?.restrictions?.group?.results ?? []).map((g) => ({ kind: 'group' as const, id: g.id ?? g.name ?? '?' }));
  return [...users, ...groups];
}

/** Keep any page whose restriction names the leaver; the engine decides "sole" (it also ignores app accounts). */
const names = (ps: Principal[], L: string) => ps.some((x) => x.kind === 'user' && x.id === L);

/** C1/C2/C3/C5/C6/C8 facts per candidate page, a few pages per call. */
export const collectPages: Collector = async (ctx, cursor) => {
  if (!(await hasConfluence(ctx))) return {};
  const c = (cursor as { i: number } | undefined) ?? { i: 0 };
  const L = ctx.leaverId;
  const graphPages = (await ctx.repo.getMeta<Record<string, string[]>>(ctx.caseId, 'graph:pages')) ?? {};
  const own = (await ctx.repo.getMeta<string[]>(ctx.caseId, 'c1:cand')) ?? [];
  const mention = new Set((await ctx.repo.getMeta<string[]>(ctx.caseId, 'c8:cand')) ?? []);
  const all = [...new Set([...Object.keys(graphPages), ...own, ...mention])].sort();
  const batch = all.slice(c.i, c.i + CONFLUENCE_CAPS.pagesPerStep);
  const objects: OwnedObject[] = [];
  const cov: Record<'C1' | 'C2' | 'C3' | 'C6' | 'C8', { found: number; scanned: number }> = { C1: { found: 0, scanned: 0 }, C2: { found: 0, scanned: 0 }, C3: { found: 0, scanned: 0 }, C6: { found: 0, scanned: 0 }, C8: { found: 0, scanned: 0 } };
  let hidden = 0;
  let contributorChecks = (await ctx.repo.getMeta<number>(ctx.caseId, 'c6:checked')) ?? 0;

  for (const id of batch) {
    let pg: V2Page;
    try {
      pg = await ctx.http.json<V2Page>('confluence', 'GET', p`/wiki/api/v2/pages/${id}`);
    } catch (e) {
      if (e instanceof HttpError && (e.denied || e.missing)) { hidden++; continue; }
      throw e;
    }
    const restr = await ctx.http.json<{ read?: Restriction; update?: Restriction }>('confluence', 'GET', p`/wiki/rest/api/content/${id}/restriction/byOperation`);
    const read = principalsOf(restr.read);
    const update = principalsOf(restr.update);
    const space = pg.spaceId ? await spaceOf(ctx, String(pg.spaceId)) : undefined;
    const personal = space?.type === 'personal' && space.spaceOwnerId === L;
    const owned = pg.ownerId === L;
    const mentions = mention.has(id) && !owned;
    cov.C1.scanned++; cov.C2.scanned++; cov.C3.scanned++;
    if (mention.has(id)) cov.C8.scanned++;
    const locked = names(update, L);
    const dark = names(read, L);
    if (!owned && !locked && !dark && !mentions && !personal) continue;

    const base = pg._links?.base ?? wiki(ctx);
    const o: OwnedObject = {
      ref: { surface: 'C1', product: 'confluence', id },
      title: pg.title,
      url: pg._links?.webui ? `${base}${pg._links.webui}` : `${wiki(ctx)}/pages/viewpage.action?pageId=${id}`,
      restriction: { read, update },
      sources: ['REST'],
    };
    if (pg.ownerId) o.ownerId = pg.ownerId;
    if (space) o.spaceKey = space.key;
    if (personal) o.personalSpaceOf = L;
    if (mentions) o.mentions = [L];
    if (owned) {
      cov.C1.found++;
      const labels = await ctx.http.json<{ results?: Array<{ name?: string }> }>('confluence', 'GET', p`/wiki/api/v2/pages/${id}/labels?limit=50`);
      o.labels = (labels.results ?? []).map((l) => l.name).filter((x): x is string => !!x);
      const children = await ctx.http.json<{ results?: unknown[]; _links?: { next?: string } }>('confluence', 'GET', p`/wiki/api/v2/pages/${id}/children?limit=25`);
      o.childCount = (children.results ?? []).length;
      if ((isRunbook(o, DEFAULT_RUNBOOK_LABELS) || o.childCount >= C6_MIN_CHILDREN) && contributorChecks < CONFLUENCE_CAPS.contributorPages) {
        contributorChecks++;
        cov.C6.scanned++;
        const versions = await ctx.http.json<{ results?: Array<{ authorId?: string }> }>('confluence', 'GET', p`/wiki/api/v2/pages/${id}/versions?limit=50`);
        const fromRest = (versions.results ?? []).map((v) => v.authorId).filter((x): x is string => !!x);
        const fromGraph = graphPages[id] ?? [];
        o.contributors = [...new Set([...fromRest, ...fromGraph])].sort();
        if (fromGraph.some((g) => !fromRest.includes(g))) o.sources = ['REST', 'GRAPH'];
        if (o.contributors.length > 0 && o.contributors.every((x) => x === L)) cov.C6.found++;
      }
    }
    if (graphPages[id] && !o.sources.includes('GRAPH')) o.sources = ['REST', 'GRAPH']; // the graph found or confirmed this page
    if (locked) cov.C2.found++;
    if (dark) cov.C3.found++;
    if (mentions) cov.C8.found++;
    objects.push(o);
  }

  const coverage: CoverageDelta[] = (Object.keys(cov) as Array<keyof typeof cov>).map((s) => ({ surface: s, found: cov[s].found, scanned: cov[s].scanned }));
  if (hidden > 0) {
    for (const s of ['C1', 'C2', 'C3'] as const) coverage.push({ surface: s, found: 0, scanned: 0, status: 'partial', reason: `${hidden} page(s) found by the graph are restricted from you: ask a Confluence admin to check them` });
  }
  const nextI = c.i + batch.length;
  if (nextI >= all.length && ctx.actorId !== L) {
    // Plan §11.3: pages view-restricted to the leaver alone never reach the admin's search.
    coverage.push({ surface: 'C3', found: 0, scanned: 0, reason: 'pages only the person can view are invisible to you, so this may be incomplete' });
  }
  return { objects, coverage, meta: { 'c6:checked': contributorChecks }, ...(nextI < all.length ? { next: { i: nextI } } : {}) };
};

interface SpacePermission { principal?: { type?: string; id?: string }; operation?: { key?: string; targetType?: string } }

/** C4: space administrators of the spaces the leaver's pages live in, plus their personal space. */
export const collectSpaces: Collector = async (ctx, cursor) => {
  if (!(await hasConfluence(ctx))) return {};
  const c = (cursor as { i: number } | undefined) ?? { i: 0 };
  const L = ctx.leaverId;
  const keys = new Set((await ctx.repo.listObjects(ctx.caseId, 'C1')).map((o) => o.spaceKey).filter((k): k is string => !!k));
  keys.add(personalSpaceKey(L));
  const all = [...keys].sort().slice(0, CONFLUENCE_CAPS.spaces);
  const batch = all.slice(c.i, c.i + 3);
  const objects: OwnedObject[] = [];
  let scanned = 0;
  for (const key of batch) {
    const found = await ctx.http.json<{ results?: V2Space[] }>('confluence', 'GET', p`/wiki/api/v2/spaces?keys=${key}`);
    const space = found.results?.[0];
    if (!space) continue;
    scanned++;
    const admins: Principal[] = [];
    let next: string | undefined = p`/wiki/api/v2/spaces/${space.id}/permissions?limit=250`;
    for (let n = 0; next && n < 8; n++) {
      const page: { results?: SpacePermission[]; _links?: { next?: string } } = await ctx.http.json('confluence', 'GET', next);
      for (const perm of page.results ?? []) {
        if (perm.operation?.key !== 'administer' || perm.operation.targetType !== 'space') continue;
        const t = perm.principal?.type;
        const id = perm.principal?.id;
        if (!id || (t !== 'user' && t !== 'group')) continue; // access classes are ignored (D-022)
        if (!admins.some((a) => a.kind === t && a.id === id)) admins.push({ kind: t, id });
      }
      next = page._links?.next;
      if (next && !next.startsWith('/wiki')) next = `/wiki${next}`;
    }
    if (!admins.some((a) => a.kind === 'user' && a.id === L)) continue;
    objects.push({
      ref: { surface: 'C4', product: 'confluence', id: space.key },
      title: space.name,
      url: `${wiki(ctx)}/spaces/${encodeURIComponent(space.key)}/settings/permissions`,
      admins,
      spaceKey: space.key,
      ...(space.type === 'personal' && space.spaceOwnerId === L ? { personalSpaceOf: L } : {}),
      sources: ['REST'],
    });
  }
  const nextI = c.i + batch.length;
  return { objects, coverage: [{ surface: 'C4', found: objects.length, scanned }], ...(nextI < all.length ? { next: { i: nextI } } : {}) };
};

/** C7: open Confluence tasks assigned to the leaver. */
export const collectTasks: Collector = async (ctx) => {
  if (!(await hasConfluence(ctx))) return {};
  const res = await ctx.http.json<{ results?: Array<{ id: string; pageId?: string; body?: { storage?: { value?: string } } }>; _links?: { next?: string } }>(
    'confluence', 'GET', p`/wiki/api/v2/tasks?assigned-to=${ctx.leaverId}&status=incomplete&body-format=storage&limit=${CONFLUENCE_CAPS.tasks}`);
  const objects: OwnedObject[] = (res.results ?? []).map((t) => {
    const text = (t.body?.storage?.value ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    return {
      ref: { surface: 'C7', product: 'confluence', id: String(t.id) },
      title: text ? `Task: ${text}` : `Open task ${t.id}`,
      url: t.pageId ? `${wiki(ctx)}/pages/viewpage.action?pageId=${t.pageId}` : wiki(ctx),
      assigneeId: ctx.leaverId,
      sources: ['REST'],
    };
  });
  const coverage: CoverageDelta[] = [{ surface: 'C7', found: objects.length, scanned: objects.length }];
  if (res._links?.next) coverage.push({ surface: 'C7', found: 0, scanned: 0, status: 'partial', reason: `first ${CONFLUENCE_CAPS.tasks} tasks only` });
  return { objects, coverage };
};

/**
 * C9 (P2): whiteboards and databases the leaver owns. Search finds what they contributed to (`type` and
 * `contributor` work in CQL, VERIFY-LOG C9); the v2 item gives the owner. Report only: there is no owner API.
 */
export const collectBoardsAndDatabases: Collector = async (ctx, cursor) => {
  if (!(await hasConfluence(ctx))) return {};
  const c = (cursor as { start: number } | undefined) ?? { start: 0 };
  const cql = `type in (whiteboard, database) AND contributor = "${ctx.leaverId.replace(/"/g, '')}"`;
  const res = await ctx.http.json<{ results?: Array<{ content?: { id?: string; type?: string } }>; size?: number; _links?: { next?: string } }>(
    'confluence', 'GET', `/wiki/rest/api/search?limit=25&start=${c.start}&cql=${encodeURIComponent(cql)}`);
  const objects: OwnedObject[] = [];
  let restricted = 0;
  for (const r of res.results ?? []) {
    const id = r.content?.id;
    const kind = r.content?.type === 'database' ? 'databases' : r.content?.type === 'whiteboard' ? 'whiteboards' : undefined;
    if (!id || !kind) continue;
    let item: { id: string; title?: string; ownerId?: string; spaceId?: string };
    try {
      item = await ctx.http.json('confluence', 'GET', `/wiki/api/v2/${kind}/${encodeURIComponent(id)}`);
    } catch (e) {
      if (e instanceof HttpError && (e.denied || e.missing)) { restricted++; continue; }
      throw e;
    }
    if (item.ownerId !== ctx.leaverId) continue;
    objects.push({
      ref: { surface: 'C9', product: 'confluence', id: String(id) },
      title: `${item.title ?? id} (${kind === 'databases' ? 'database' : 'whiteboard'})`,
      url: `${wiki(ctx)}/${kind === 'databases' ? 'database' : 'whiteboard'}/${encodeURIComponent(String(id))}`,
      ownerId: ctx.leaverId,
      sources: ['REST'],
    });
  }
  const scanned = res.results?.length ?? 0;
  const coverage: CoverageDelta[] = [{ surface: 'C9', found: objects.length, scanned }];
  if (restricted > 0) coverage.push({ surface: 'C9', found: 0, scanned: 0, status: 'partial', reason: `${restricted} item(s) could not be read` });
  const nextStart = c.start + scanned;
  if (res._links?.next && scanned > 0 && nextStart < CONFLUENCE_CAPS.boards) return { objects, coverage, next: { start: nextStart } };
  if (res._links?.next) coverage.push({ surface: 'C9', found: 0, scanned: 0, status: 'partial', reason: `checked the first ${CONFLUENCE_CAPS.boards} whiteboards and databases` });
  return { objects, coverage };
};
