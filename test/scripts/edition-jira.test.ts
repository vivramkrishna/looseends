import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { DUMMY_APP_ID, jiraEditionManifest, withGraphKeys } from '../../scripts/edition-jira';

const root = resolve(import.meta.dirname, '../..');
const source = readFileSync(resolve(root, 'manifest.yml'), 'utf8');
const judgesId: string = parse(source).app.id;
const listedId = 'ari:cloud:ecosystem::app/11111111-2222-4333-8444-555555555555';

describe('Jira-only Marketplace edition manifest', () => {
  const m = parse(jiraEditionManifest(source, listedId));
  const scopes: string[] = m.permissions.scopes;

  it('uses its own app ID, never the judges\' one', () => {
    expect(m.app.id).toBe(listedId);
    expect(() => jiraEditionManifest(source, judgesId)).toThrow(/judges/);
  });

  it('falls back to a dummy ID that cannot deploy until forge register runs', () => {
    expect(parse(jiraEditionManifest(source, '')).app.id).toBe(DUMMY_APP_ID);
  });

  it('asks for no Confluence access and is no longer a Jira + Confluence app', () => {
    expect(scopes.filter((s) => /confluence/i.test(s))).toEqual([]);
    expect(m.app.compatibility).toBeUndefined();
    expect(JSON.stringify(m.modules)).not.toMatch(/confluence:/);
    expect(m.app.rovo.description).not.toMatch(/confluence/i);
    expect(m.app.rovo.description.length).toBeLessThanOrEqual(100);
  });

  it('keeps every Jira, graph and platform scope and every module', () => {
    const original = parse(source);
    const kept = (original.permissions.scopes as string[]).filter((s) => !/confluence/i.test(s));
    expect(scopes).toEqual(kept);
    expect(scopes).toContain('read:graph:team:atlassian');
    expect(Object.keys(m.modules)).toEqual(Object.keys(original.modules));
    expect(m.resources).toEqual(original.resources);
  });
});

describe('graph query keys for the listed app', () => {
  const queries = readFileSync(resolve(root, 'src/forge/twg/queries.ts'), 'utf8');

  it('swaps in the listed app\'s own keys (persisted queries are registered per app ID)', () => {
    const out = withGraphKeys(queries, { teammates: 'aaaaaaaa-1111-4222-8333-444444444444' });
    expect(out).toContain("teammates: 'aaaaaaaa-1111-4222-8333-444444444444'");
    expect(out).not.toContain('131aac59-2690-4e90-89bc-10510e277c9c');
    expect(out).toContain("ownedPages: '8e0779d0-8e3f-46bf-a6f9-292c95749990'"); // unused without Confluence
  });

  it('refuses an unknown query name or a file whose shape changed', () => {
    expect(() => withGraphKeys(queries, { nope: 'x' })).toThrow(/nope/);
    expect(() => withGraphKeys('export const X = 1;', { teammates: 'x' })).toThrow(/teammates/);
  });
});
