import { describe, expect, it } from 'vitest';
import { jqlInProjects } from '../../src/engine/scope';
import { jiraAdapters } from '../../src/forge/executor/jira';
import { createHttp } from '../../src/forge/http';
import { caseService } from '../../src/forge/service';
import { demoSite, fakeTransport } from './fake-jira';
import { memoryRepo } from './memory-repo';

const L = 'acc-leaver';

function setup() {
  let t = Date.parse('2026-12-01T09:00:00Z');
  let n = 0;
  const http = createHttp(fakeTransport(demoSite()), { sleep: async () => {} });
  return caseService({ repo: memoryRepo(), http, actor: 'acc-admin', siteUrl: 'https://fake.atlassian.net', adapters: jiraAdapters(http), now: () => (t += 1000), newId: () => `id-${++n}`, budgetMs: 60_000 });
}

async function scanned(svc: ReturnType<typeof setup>, caseId: string) {
  await svc.startScan(caseId);
  for (let i = 0; i < 60; i++) { const r = await svc.scanStep(caseId); if ('done' in r && r.done) break; }
  return svc.view(caseId);
}

describe('role change scope', () => {
  it('matches JQL limited to a project', () => {
    expect(jqlInProjects('project = LEOPS AND statusCategory != Done', ['LEOPS'])).toBe(true);
    expect(jqlInProjects('project in (OPS, "LEOPS") ORDER BY rank', ['LEOPS'])).toBe(true);
    expect(jqlInProjects('project = LEOPS2', ['LEOPS'])).toBe(false);
    expect(jqlInProjects('assignee = currentUser()', ['LEOPS'])).toBe(false);
  });

  it('hands over only what is in the projects they leave, and needs a scope', async () => {
    const svc = setup();
    await expect(svc.createCase({ leaverId: L, mode: 'role-change' })).rejects.toThrow(/projects or spaces/);
    const all = await svc.createCase({ leaverId: L });
    const full = new Set((await scanned(svc, all.id)).analysis!.findings.map((f) => `${f.surface}:${f.ref.id}`));
    const c = await svc.createCase({ leaverId: L, mode: 'role-change', scope: { projects: ['leops'] } });
    const v = await scanned(svc, c.id);
    expect(v.case.mode).toBe('role-change');
    expect(v.scope).toEqual({ projects: ['LEOPS'], spaces: [] });
    const keys = v.analysis!.findings.map((f) => `${f.surface}:${f.ref.id}`);
    expect(keys).toContain('J7:LEOPS');
    expect(keys).toContain('J1:20001'); // project = LEOPS
    expect(keys).not.toContain('J1:20002'); // a personal triage filter, not the team's
    expect(keys).not.toContain('J3:30001'); // dashboard reads nothing in LEOPS
    expect(keys.every((k) => full.has(k))).toBe(true);
    const other = await svc.createCase({ leaverId: L, mode: 'role-change', scope: { projects: ['OTHER'] } });
    expect((await scanned(svc, other.id)).analysis!.findings).toEqual([]);
  });
});
