// Teamwork Graph client (plan §15.2). Only `customQuery` on the persisted queries is used: it is the
// shape proven on the dev site (V12). Rows come back as node ARIs; callers map them to ids.
// No Forge import: the transport is injected (forge/platform.ts wires requestTeamworkGraph).

export type GraphTransport = (query: string, variables: Record<string, unknown>) => Promise<{ status: number; body: unknown }>;

export class GraphError extends Error {
  constructor(readonly op: string, message: string) { super(`${op}: ${message}`); }
}

interface GqlBody<T> { data?: T; errors?: Array<{ message?: string; extensions?: { code?: string } }> }
interface CustomData {
  customQuery?: {
    edges?: Array<{ node?: { columns?: Array<{ key: string; value?: { __typename?: string; id?: string } | null }> } }>;
    pageInfo?: { hasNextPage?: boolean };
  } | null;
}

export interface GraphRows { rows: Array<Record<string, string>>; truncated: boolean }

const CUSTOM = `query looseends_custom($k: String!, $p: CypherRequestParams) {
  customQuery(queryKey: $k, queryParams: $p, first: 25) {
    edges { node { columns { key value { __typename ... on CypherQueryResultNode { id } } } } }
    pageInfo { hasNextPage }
  }
}`;

const RETRYABLE = /not permitted to query this organization/i;

export function graphClient(transport: GraphTransport, opts: { sleep?: (ms: number) => Promise<void> } = {}) {
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  async function gql<T>(op: string, query: string, variables: Record<string, unknown>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const res = await transport(query, variables);
      const body = (res.body ?? {}) as GqlBody<T>;
      const message = (body.errors ?? []).map((e) => e.message ?? e.extensions?.code ?? 'error').join('; ');
      if (message && RETRYABLE.test(message) && attempt < 3) { await sleep(500 * attempt); continue; }
      if (res.status < 200 || res.status >= 300) throw new GraphError(op, `HTTP ${res.status}${message ? ` ${message}` : ''}`);
      if (message) throw new GraphError(op, message);
      if (!body.data) throw new GraphError(op, 'no data');
      return body.data;
    }
  }

  return {
    /** Run a persisted Cypher query; each row maps RETURN column names to node ARIs. */
    async custom(op: string, queryKey: string, params: Record<string, string>): Promise<GraphRows> {
      const data = await gql<CustomData>(op, CUSTOM, { k: queryKey, p: params });
      if (!data.customQuery) throw new GraphError(op, 'customQuery returned nothing');
      const rows = (data.customQuery.edges ?? []).map((e) => {
        const row: Record<string, string> = {};
        for (const c of e.node?.columns ?? []) if (c.value?.id) row[c.key] = c.value.id;
        return row;
      });
      return { rows, truncated: data.customQuery.pageInfo?.hasNextPage === true };
    },
  };
}

export type GraphClient = ReturnType<typeof graphClient>;

export const userAri = (accountId: string) => `ari:cloud:identity::user/${accountId}`;
/** `ari:cloud:identity::user/{accountId}` -> accountId */
export const accountIdOf = (ari: string) => (ari.includes('::user/') ? ari.slice(ari.indexOf('::user/') + 7) : undefined);
/** `ari:cloud:confluence:{cloudId}:page/{id}` -> id */
export const pageIdOf = (ari: string) => /:page\/(\d+)$/.exec(ari)?.[1];
