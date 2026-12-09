import { describe, expect, it } from 'vitest';
import { resolveSettings } from '../../src/engine';
import { createHttp } from '../../src/forge/http';
import { autoStart, isOffboardingTicket, leaverOf, purgeOldCases } from '../../src/forge/offboarding';
import { caseService } from '../../src/forge/service';
import { demoSite, fakeTransport } from './fake-jira';
import { memoryRepo } from './memory-repo';

const L = 'acc-leaver';
const FIELD = 'customfield_10050';

function setup() {
  const site = demoSite();
  site.fields = [...(site.fields ?? []), { id: FIELD, name: 'Person leaving', custom: 'com.atlassian.jira.plugin.system.customfieldtypes:userpicker', multi: false }];
  site.issues.push({ key: 'LEOPS-90', summary: 'Offboard the leaver', project: 'LEOPS', status: 'new', priority: 'Medium', components: [], comments: [], issueType: 'Offboarding', userFields: { [FIELD]: [L] } });
  site.issues.push({ key: 'LEOPS-91', summary: 'A normal task', project: 'LEOPS', status: 'new', priority: 'Medium', components: [], comments: [], userFields: { [FIELD]: [L] } });
  site.issues.push({ key: 'OTHER-5', summary: 'Offboard in another project', project: 'OTHER', status: 'new', priority: 'Medium', components: [], comments: [], issueType: 'Offboarding', userFields: { [FIELD]: [L] } });
  let t = Date.parse('2026-12-01T09:00:00Z');
  let n = 0;
  const http = createHttp(fakeTransport(site), { sleep: async () => {}, defaultPrincipal: 'app' });
  const repo = memoryRepo();
  const svc = caseService({ repo, http, actor: 'app', siteUrl: '', adapters: {}, now: () => (t += 1000), newId: () => `id-${++n}` });
  return { site, http, repo, svc, advance: (ms: number) => { t += ms; } };
}

describe('offboarding tickets', () => {
  it('lists the user-picker custom fields for the Settings picker (no other field types, no JSM Approvers)', async () => {
    const { site, svc } = setup();
    site.fields = [...(site.fields ?? []),
      { id: 'customfield_10060', name: 'Approvers', custom: 'com.atlassian.jira.plugin.system.customfieldtypes:multiuserpicker', multi: true },
      { id: 'customfield_10061', name: 'Story points', custom: 'com.atlassian.jira.plugin.system.customfieldtypes:float', multi: false }];
    const opts = await svc.userFieldOptions();
    expect(opts.map((o) => o.id)).toContain(FIELD);
    expect(opts.find((o) => o.id === FIELD)?.name).toBe('Person leaving');
    expect(opts.map((o) => o.id)).not.toContain('customfield_10060');
    expect(opts.map((o) => o.id)).not.toContain('customfield_10061');
  });

  it('matches projects and work types (by name or id, any case); empty lists match all', () => {
    const s = resolveSettings({ offboardingProjects: ['LEOPS'], offboardingIssueTypes: ['offboarding'] });
    expect(isOffboardingTicket(s, 'LEOPS', { name: 'Offboarding' })).toBe(true);
    expect(isOffboardingTicket(s, 'LEOPS', { name: 'Task' })).toBe(false);
    expect(isOffboardingTicket(s, 'OTHER', { name: 'Offboarding' })).toBe(false);
    expect(isOffboardingTicket(resolveSettings({ offboardingIssueTypes: ['10050'] }), 'ANY', { id: '10050' })).toBe(true);
    expect(isOffboardingTicket(resolveSettings({}), undefined, undefined)).toBe(true);
  });

  it('reads the leaver from single and multi user pickers', () => {
    expect(leaverOf({ accountId: 'a' })).toBe('a');
    expect(leaverOf([{ accountId: 'b' }, { accountId: 'c' }])).toBe('b');
    expect(leaverOf(null)).toBeUndefined();
    expect(leaverOf('a')).toBeUndefined();
  });
});

describe('auto-start', () => {
  it('opens one confidential case for a configured offboarding ticket naming the person, and nothing else', async () => {
    const { svc, site } = setup();
    expect(await autoStart(svc, createHttp(fakeTransport(site)), 'LEOPS-90')).toBe('skipped'); // off by default
    await svc.saveSettings({ autoStart: true, leaverField: FIELD, offboardingProjects: ['LEOPS'], offboardingIssueTypes: ['Offboarding'] });
    const http = createHttp(fakeTransport(site), { sleep: async () => {}, defaultPrincipal: 'app' });
    expect(await autoStart(svc, http, 'LEOPS-91')).toBe('skipped'); // wrong work type
    expect(await autoStart(svc, http, 'OTHER-5')).toBe('skipped'); // wrong project
    expect(await autoStart(svc, http, 'LEOPS-90')).toBe('created');
    expect(await autoStart(svc, http, 'LEOPS-90')).toBe('exists');
    const cases = await svc.listCases();
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({ leaverId: L, ticketKey: 'LEOPS-90', step: 'scan', createdBy: 'app' });
    expect((await svc.view(cases[0]!.id)).announced).toBe(false);
    expect(site.calls.filter((c) => c.includes('LEOPS-90')).every((c) => c.startsWith('app '))).toBe(true);
  });
});

describe('retention', () => {
  it('purges cases older than the setting and keeps the rest; 0 keeps everything', async () => {
    const { svc, advance, repo } = setup();
    const old = await svc.createCase({ leaverId: L });
    advance(40 * 86_400_000);
    const fresh = await svc.createCase({ leaverId: L });
    await svc.saveSettings({ retentionDays: 0 });
    expect(await purgeOldCases(svc, Date.parse('2026-12-01T09:00:00Z') + 41 * 86_400_000)).toBe(0);
    await svc.saveSettings({ retentionDays: 30 });
    expect(await purgeOldCases(svc, Date.parse('2026-12-01T09:00:00Z') + 41 * 86_400_000)).toBe(1);
    expect((await repo.getCase(old.id))!.deletedAt).toBeDefined();
    expect((await repo.getCase(fresh.id))!.deletedAt).toBeUndefined();
    expect(await purgeOldCases(svc, Date.parse('2026-12-01T09:00:00Z') + 41 * 86_400_000)).toBe(0); // already purged
  });
});
