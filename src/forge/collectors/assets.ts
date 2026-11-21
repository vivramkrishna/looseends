// X3 (plan §11.3, P2): JSM Assets objects with a User attribute naming the leaver. Read as the admin through
// the Assets REST API (V14). Only ids, the object label and type and the attribute name are kept: Assets
// answers include the user's email in display values, which we never store.
import type { OwnedObject } from '../../shared/types';
import { HttpError, p } from '../http';
import type { Collector, CoverageDelta } from './types';

export const ASSETS_CAPS = { attributeNames: 20, objectsPerName: 200 } as const;
const PAGE = 50;

interface Cursor { wid: string; names: string[]; i: number; startAt: number }
interface AqlObject { id: string; objectKey?: string; label?: string; objectType?: { id?: string; name?: string; objectSchemaId?: string } }

/** AQL string literal: quotes and backslashes escaped. */
export const aqlString = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

const skipped = (reason: string): CoverageDelta => ({ surface: 'X3', found: 0, scanned: 0, status: 'skipped', reason, notApplicable: true });

export const collectAssets: Collector = async (ctx, cursor) => {
  let c = cursor as Cursor | undefined;
  if (!c) {
    let wid: string | undefined;
    try {
      const ws = await ctx.http.json<{ values?: Array<{ workspaceId?: string }> }>('jira', 'GET', '/rest/servicedeskapi/assets/workspace');
      wid = ws.values?.[0]?.workspaceId;
    } catch (e) {
      if (e instanceof HttpError && (e.missing || e.denied || e.status === 400)) return { coverage: [skipped('Assets is not on this site (or not available to you)')] };
      throw e;
    }
    if (!wid) return { coverage: [skipped('Assets is not on this site')] };
    const base = p`/jsm/assets/workspace/${wid}/v1`;
    const schemas = await ctx.http.json<{ values?: Array<{ id: string }> }>('jira', 'GET', `${base}/objectschema/list`);
    const names = new Set<string>();
    for (const s of schemas.values ?? []) {
      const attrs = await ctx.http.json<Array<{ name: string; type: number }>>('jira', 'GET', `${base}${p`/objectschema/${s.id}/attributes`}`);
      for (const a of attrs) if (a.type === 2) names.add(a.name); // 2 = User
    }
    if (names.size === 0) return { coverage: [{ surface: 'X3', found: 0, scanned: 0, reason: 'no Assets attribute holds a person (User type)' }] };
    const list = [...names].sort();
    const coverage: CoverageDelta[] = [];
    if (list.length > ASSETS_CAPS.attributeNames) coverage.push({ surface: 'X3', found: 0, scanned: 0, status: 'partial', reason: `checked the first ${ASSETS_CAPS.attributeNames} person attributes` });
    c = { wid, names: list.slice(0, ASSETS_CAPS.attributeNames), i: 0, startAt: 0 };
    return { coverage, next: c };
  }
  const name = c.names[c.i]!;
  const base = p`/jsm/assets/workspace/${c.wid}/v1`;
  const page = await ctx.http.json<{ values?: AqlObject[]; isLast?: boolean }>('jira', 'POST', `${base}/object/aql?startAt=${c.startAt}&maxResults=${PAGE}`,
    { qlQuery: `${aqlString(name)} = ${aqlString(ctx.leaverId)}` });
  const values = page.values ?? [];
  const site = ctx.siteUrl.replace(/\/$/, '');
  const objects: OwnedObject[] = values.map((o) => ({
    ref: { surface: 'X3', product: 'jira', id: String(o.id) },
    title: `${o.label ?? o.objectKey ?? o.id} (${o.objectType?.name ?? 'object'}, ${name})`,
    url: `${site}/jira/assets/object/${encodeURIComponent(String(o.id))}`,
    ownerId: ctx.leaverId,
    sources: ['REST'],
  }));
  const coverage: CoverageDelta[] = [{ surface: 'X3', found: objects.length, scanned: values.length }];
  const more = page.isLast === false && values.length > 0;
  if (more && c.startAt + values.length < ASSETS_CAPS.objectsPerName) return { objects, coverage, next: { ...c, startAt: c.startAt + values.length } };
  if (more) coverage.push({ surface: 'X3', found: 0, scanned: 0, status: 'partial', reason: `listed the first ${ASSETS_CAPS.objectsPerName} objects per attribute` });
  return { objects, coverage, next: c.i + 1 < c.names.length ? { ...c, i: c.i + 1, startAt: 0 } : undefined };
};
