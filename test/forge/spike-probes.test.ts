import { describe, expect, it } from 'vitest';
import { ALL_PROBES, fillBody, fillPath, missingParams, probeById, redact } from '../../src/forge/spikes/probes';

describe('spike probes', () => {
  it('encodes params into paths so a value cannot change the route', () => {
    expect(fillPath('/rest/api/3/filter/{filterId}/owner', { filterId: '1/../../x?y' })).toBe('/rest/api/3/filter/1%2F..%2F..%2Fx%3Fy/owner');
  });

  it('fills body templates deeply', () => {
    expect(fillBody({ a: ['{to}'], b: { c: 'x {to}' }, n: 3 }, { to: 'acc-1' })).toEqual({ a: ['acc-1'], b: { c: 'x acc-1' }, n: 3 });
  });

  it('drops personal fields', () => {
    expect(redact({ accountId: 'a', emailAddress: 'e@x', owner: { avatarUrls: {}, displayName: 'D' } })).toEqual({ accountId: 'a', owner: { displayName: 'D' } });
  });

  it('reports missing params but lets who default to the caller', () => {
    const p = probeById('w-filter-owner')!;
    expect(missingParams(p, { filterId: '1' })).toEqual(['to']);
    expect(missingParams(probeById('filters-plain')!, {})).toEqual([]);
  });

  it('has unique ids and marks every non-GET probe as a write unless it is a read-only POST search', () => {
    const ids = ALL_PROBES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const readPosts = ['jql-open', 'jql-was-during', 'jql-approvals'];
    for (const p of ALL_PROBES) if (p.method && p.method !== 'GET' && !readPosts.includes(p.id)) expect(p.write, p.id).toBe(true);
  });
});
