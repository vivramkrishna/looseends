import { describe, expect, it } from 'vitest';
import { jiraAdapters } from '../../src/forge/executor/jira';
import { createHttp } from '../../src/forge/http';
import { caseStatus, departureImpact, resolvePerson, type RovoDeps, suggestSuccessor } from '../../src/forge/rovo-core';
import { caseService } from '../../src/forge/service';
import { demoSite, fakeTransport } from './fake-jira';
import { memoryRepo } from './memory-repo';

function deps(admin = true) {
  const s = demoSite();
  const http = createHttp(fakeTransport(s), { sleep: async () => {} });
  const repo = memoryRepo();
  const d: RovoDeps = { http, repo, actor: 'acc-admin', siteUrl: 'https://fake.atlassian.net', isAdmin: async () => admin, quickScanMs: 60_000 };
  return { s, d };
}

describe('Rovo actions (read-only)', () => {
  it('Confluence that could not be read is listed as not checked, with the likely reasons', async () => {
    const { s, d } = deps();
    s.confluence = false;
    const r = await departureImpact(d, { person: 'Lee Leaver' }) as Record<string, unknown> & { notChecked: Array<{ what: string; reason: string }> };
    const c = r.notChecked.filter((x) => /isn't installed in it/.test(x.reason));
    expect(c.length).toBeGreaterThan(3);
    expect(c[0]!.reason).toMatch(/Confluence isn't on this site, or Loose Ends isn't installed in it/);
  });

  it('the next step reads right for any caller (Rovo or an MCP client) and says the tool changes nothing', async () => {
    const { d } = deps();
    const r = await departureImpact(d, { person: 'Lee Leaver' }) as { next: string };
    expect(r.next).not.toMatch(/Rovo/);
    expect(r.next).toMatch(/read-only/);
  });

  it('a quick scan cut short says so, and lists every check it did not reach as not checked', async () => {
    const { d } = deps();
    const r = await departureImpact({ ...d, quickScanMs: 0 }, { person: 'Lee Leaver' }) as Record<string, unknown> & { notChecked: Array<{ what: string }> };
    expect(r.partial).toBe(true);
    expect(r.note).toMatch(/time limit/);
    expect(r.notChecked.length).toBeGreaterThan(5);
  });

  it('refuse non-admins', async () => {
    const { d } = deps(false);
    expect(await departureImpact(d, { person: 'Lee Leaver' })).toEqual({ error: 'Only Jira admins can see departure impact.' });
    expect(await caseStatus(d, { issueKey: 'LEOPS-5' })).toEqual({ error: 'Only Jira admins can see departure impact.' });
  });

  it('resolve people by exact name, account id, or return the matches to ask', async () => {
    const { d } = deps();
    expect((await resolvePerson(d.http, 'Maya')).person?.accountId).toBe('acc-maya');
    expect((await resolvePerson(d.http, 'nobody here')).error).toMatch(/Nobody/);
    expect((await resolvePerson(d.http, 'a')).matches?.length).toBeGreaterThan(1);
  });

  it('quick scan answers in memory: headline, top items with successors, nothing stored on the site', async () => {
    const { s, d } = deps();
    const r = await departureImpact(d, { person: 'Lee Leaver' }) as Record<string, unknown> & { top: Array<{ object: string; suggestedSuccessor: { name: string } | null }> };
    expect(r.source).toBe('quick scan');
    expect(r.partial).toBe(false);
    expect(r.headline).toMatch(/^If Lee Leaver were deactivated today, \d+ things would break/);
    expect(r.top.length).toBeGreaterThan(5);
    expect(r.top.find((t) => t.object.startsWith('LEOPS-1'))!.suggestedSuccessor?.name).toBe('Maya');
    expect(await d.repo.listCases()).toEqual([]);
    expect(s.calls.filter((c) => / (PUT|POST|DELETE) /.test(c) && !c.includes('/search/'))).toEqual([]); // reads only
  });

  it('reuses a recent case, reports case status by ticket, and suggests a successor for one object', async () => {
    const { d } = deps();
    const svc = caseService({ repo: d.repo, http: d.http, actor: 'acc-admin', siteUrl: d.siteUrl, adapters: jiraAdapters(d.http) });
    const c = await svc.createCase({ leaverId: 'acc-leaver', ticketKey: 'LEOPS-5' });
    await svc.startScan(c.id);
    for (let i = 0; i < 50; i++) { const r = await svc.scanStep(c.id); if ('done' in r && r.done) break; }
    expect((await departureImpact(d, { person: 'Lee Leaver' }) as { source: string }).source).toBe('case');
    expect(await caseStatus(d, { issueKey: 'leops-5' })).toMatchObject({ person: 'Lee Leaver', ticket: 'LEOPS-5', verdict: 'CANNOT_DETERMINE' });
    const sug = await suggestSuccessor(d, { objectUrl: 'https://fake.atlassian.net/browse/LEOPS-1', person: 'Lee Leaver' }) as { suggestions: Array<{ name: string; why: string[] }> };
    expect(sug.suggestions[0]!.name).toBe('Maya');
    expect(sug.suggestions[0]!.why.join(' ')).toMatch(/commented/);
    expect(await suggestSuccessor(d, { objectUrl: 'https://fake.atlassian.net/browse/NOPE-1', person: 'Lee Leaver' })).toMatchObject({ error: expect.stringMatching(/not among/) });
  });
});
