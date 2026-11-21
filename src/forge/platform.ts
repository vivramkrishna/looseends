// The only place that binds @forge/api and @forge/sql to the injectable interfaces.
import api, { assumeTrustedRoute } from '@forge/api';
import { migrationRunner, sql } from '@forge/sql';
import { createHttp, type Transport } from './http';
import { graphClient } from './twg/client';
import { type Db, sqlRepo } from './store/sql';

// Paths are built with the encoding `p` tag in http.ts, which plays the role of `route` (DECISIONS D-029).
const transport: Transport = async (product, principal, method, path, body) => {
  const client = principal === 'user' ? api.asUser() : api.asApp();
  const init: { method: string; headers: Record<string, string>; body?: string } = {
    method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  const r = assumeTrustedRoute(path);
  return product === 'jira' ? client.requestJira(r, init) : client.requestConfluence(r, init);
};

let migrated: Promise<void> | undefined;

const db: Db = {
  async query<T>(q: string, params: unknown[] = []) {
    const res = await sql.prepare<T>(q).bindParams(...(params as never[])).execute();
    return res.rows as T[];
  },
  async exec(q: string, params: unknown[] = []) {
    await sql.prepare(q).bindParams(...(params as never[])).execute();
  },
  async migrate(migrations) {
    // Once per warm function instance; the runner skips names it has already applied.
    migrated ??= (async () => {
      let runner = migrationRunner;
      for (const [name, statement] of migrations) runner = runner.enqueue(name, statement);
      await runner.run();
    })().catch((e) => { migrated = undefined; throw e; });
    await migrated;
  },
};

export const http = createHttp(transport);
/** For triggers: no user is present, so every call runs as the app. */
export const httpApp = createHttp(transport, { defaultPrincipal: 'app' });

// Teamwork Graph only answers asUser (S1).
export const graph = graphClient(async (query, variables) => {
  const res = await api.asUser().requestTeamworkGraph(query, variables);
  const text = await res.text();
  let body: unknown;
  try { body = text ? JSON.parse(text) : undefined; } catch { body = text; }
  return { status: res.status, body };
});
export const repo = sqlRepo(db);

/** The caller holds the global ADMINISTER permission (asUser). */
export async function isJiraAdmin(): Promise<boolean> {
  try {
    const r = await http.json<{ permissions?: { ADMINISTER?: { havePermission?: boolean } } }>('jira', 'GET', '/rest/api/3/mypermissions?permissions=ADMINISTER');
    return r.permissions?.ADMINISTER?.havePermission === true;
  } catch { return false; }
}
