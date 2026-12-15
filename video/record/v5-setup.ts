/* eslint-disable @typescript-eslint/no-explicit-any -- one-off set-up script over loosely typed REST payloads */
// V5 set-up on northwind-ops, as the signed-in admin (Maya): demo objects that Sam Rivera holds, before Sam is
// deactivated with no check. Idempotent: reuses objects found by name. Writes raw/v5-setup.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, SITE } from './browser';
import { RAW } from './kit';

export const SAM = '712020:8e5ddf78-0b39-415e-80d4-747b2cb51ad5';
const ctx = await launch();
// Writes go from inside a site tab (same origin), which Jira's XSRF check accepts for the signed-in session.
const tab = await ctx.newPage();
await tab.goto(`${SITE}/jira`, { waitUntil: 'domcontentloaded' });
async function call(method: string, path: string, data?: unknown) {
  const r = await tab.evaluate(async ([m, u, d]) => {
    const res = await fetch(u as string, { method: m as string, headers: { 'Content-Type': 'application/json', 'X-Atlassian-Token': 'no-check' }, ...(d !== null ? { body: d as string } : {}) });
    return { ok: res.ok, status: res.status, text: await res.text() };
  }, [method, path, data !== undefined ? JSON.stringify(data) : null] as const);
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${r.text.slice(0, 300)}`);
  return r.text ? JSON.parse(r.text) : {};
}
const out: Record<string, unknown> = {};

// 1. Filter, shared with the LEOPS project, owned by Sam.
const FNAME = "Sam's open payments work";
let filter = (await call('GET', `/rest/api/3/filter/search?filterName=${encodeURIComponent(FNAME)}&expand=owner`)).values?.find((f: any) => f.name === FNAME);
if (!filter) {
  const proj = await call('GET', '/rest/api/3/project/LEOPS');
  filter = await call('POST', '/rest/api/3/filter', {
    name: FNAME, description: 'Open Payments work in LEOPS. Feeds the Payments team board.',
    jql: 'project = LEOPS AND statusCategory != Done ORDER BY created DESC',
    sharePermissions: [{ type: 'project', project: { id: proj.id } }],
  });
}
out.filter = { id: filter.id, name: FNAME };

// 2. Board built on that filter (created while Maya still owns the filter).
const BNAME = 'Payments team board';
const boards = await call('GET', `/rest/agile/1.0/board?name=${encodeURIComponent(BNAME)}`);
let board = boards.values?.find((b: any) => b.name === BNAME);
if (!board) board = await call('POST', '/rest/agile/1.0/board', { name: BNAME, type: 'kanban', filterId: Number(filter.id), location: { type: 'project', projectKeyOrId: 'LEOPS' } });
out.board = { id: board.id, name: BNAME };

// 3. Hand the filter to Sam.
const f2 = await call('GET', `/rest/api/3/filter/${filter.id}?expand=owner`);
if (f2.owner?.accountId !== SAM) await call('PUT', `/rest/api/3/filter/${filter.id}/owner`, { accountId: SAM });

// 4. Component led by Sam, new work goes to the component lead.
const CNAME = 'Payments API';
const comps = await call('GET', '/rest/api/3/project/LEOPS/components');
let comp = comps.find((c: any) => c.name === CNAME);
if (!comp) comp = await call('POST', '/rest/api/3/component', { name: CNAME, project: 'LEOPS', leadAccountId: SAM, assigneeType: 'COMPONENT_LEAD', description: 'Payments API work. New items go to the component lead.' });
else if (comp.lead?.accountId !== SAM) comp = await call('PUT', `/rest/api/3/component/${comp.id}`, { leadAccountId: SAM, assigneeType: 'COMPONENT_LEAD' });
out.component = { id: comp.id, name: CNAME };

// 5. No Confluence page: Confluence refuses a restriction that leaves out the admin who sets it ("Must include
// yourself"), so a page only Sam can edit can't be staged without signing in as Sam. Clean up an earlier try.
const space = (await call('GET', '/wiki/api/v2/spaces?keys=LEDEMO')).results[0];
const old = (await call('GET', `/wiki/api/v2/spaces/${space.id}/pages?title=${encodeURIComponent('Payments on-call notes')}`)).results?.[0];
if (old) await call('DELETE', `/wiki/api/v2/pages/${old.id}`); // moves it to the space trash

writeFileSync(join(RAW, 'v5-setup.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
await tab.close();
await ctx.browser()?.close();
