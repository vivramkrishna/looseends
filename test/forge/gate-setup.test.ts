import { describe, expect, it } from 'vitest';
import { addGate, ensureDemoGate, gateAri, GATE_RULE } from '../../src/forge/gate-setup';
import { createHttp, type RawResponse, type Transport } from '../../src/forge/http';

const APP = '2ac8dcb6-c560-47d1-96e2-1e9af0454058';
const ENV = '4362ab76-8e5d-4339-8f42-95f968dd68e7';
const ARI = `ari:cloud:ecosystem::extension/${APP}/${ENV}/static/looseends-ready-gate`;
const WF = 'Software Simplified Workflow for Project LEOPS';

const read = (doneValidators: Array<{ ruleKey: string; parameters?: Record<string, unknown> }> = []) => ({
  statuses: [
    { id: '10001', name: 'Done', statusCategory: 'DONE', statusReference: '10001' },
    { id: '10002', name: 'Backlog', statusCategory: 'TODO', statusReference: '10002' },
  ],
  workflows: [{
    id: 'wf-1', name: WF, version: { id: 'v3', versionNumber: 3 }, description: '', startPointLayout: { x: 0, y: 0 },
    statuses: [{ statusReference: '10002' }, { statusReference: '10001' }],
    transitions: [
      { id: '1', name: 'Create', type: 'INITIAL', toStatusReference: '10002', validators: [{ ruleKey: 'system:check-permission-validator', parameters: {} }] },
      { id: '11', name: 'Backlog', type: 'GLOBAL', toStatusReference: '10002', validators: [] },
      { id: '41', name: 'Done', type: 'GLOBAL', toStatusReference: '10001', validators: doneValidators },
    ],
  }],
});

describe('gate setup', () => {
  it('derives the validator id from any module of this app and environment', () => {
    expect(gateAri(`ari:cloud:ecosystem::extension/${APP}/${ENV}/static/looseends-console`)).toBe(ARI);
    expect(gateAri(undefined)).toBeUndefined();
    expect(gateAri('not an ari')).toBeUndefined();
  });

  it('adds the gate to every transition into a done status and leaves the others alone', () => {
    const r = addGate(read(), ARI);
    expect(r.kind).toBe('add');
    if (r.kind !== 'add') return;
    expect(r.transitions).toEqual(['Done']);
    const t = r.payload.workflows[0]!.transitions;
    expect(t.find((x) => x.id === '41')!.validators).toEqual([{ ruleKey: GATE_RULE, parameters: { key: ARI, config: '' } }]);
    expect(t.find((x) => x.id === '11')!.validators).toEqual([]);
    expect(t.find((x) => x.id === '1')!.validators).toHaveLength(1);
    // The update must name the version it was read at, or Jira rejects it as stale.
    expect(r.payload.workflows[0]!.version).toEqual({ id: 'v3', versionNumber: 3 });
    expect(r.payload.statuses.map((s) => s.id)).toEqual(['10001', '10002']);
  });

  it('changes nothing when the gate is already on the done transition', () => {
    expect(addGate(read([{ ruleKey: GATE_RULE, parameters: { key: ARI, config: '' } }]), ARI).kind).toBe('present');
  });

  it('says so when the workflow has no transition into a done status', () => {
    const r = read();
    r.workflows[0]!.transitions = r.workflows[0]!.transitions.filter((t) => t.id !== '41');
    expect(addGate(r, ARI).kind).toBe('none');
  });
});

/** A responder for the four Jira calls ensureDemoGate makes. */
function site(opts: { schemeProjects?: string[]; otherScheme?: boolean; gate?: boolean }) {
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];
  const res = (status: number, body: unknown): RawResponse => ({ status, headers: new Headers(), text: async () => JSON.stringify(body) });
  const transport: Transport = async (_p, _who, method, path, body) => {
    calls.push({ method, path, body });
    if (path.startsWith('/rest/api/3/workflowscheme/project')) {
      return res(200, { values: [{ projectIds: opts.schemeProjects ?? ['10001'], workflowScheme: { id: 7, defaultWorkflow: WF, issueTypeMappings: {} } }] });
    }
    if (path.startsWith('/rest/api/3/workflowscheme')) {
      const values = [{ id: 7, defaultWorkflow: WF, issueTypeMappings: {} }, ...(opts.otherScheme ? [{ id: 8, defaultWorkflow: 'jira', issueTypeMappings: { 10004: WF } }] : [])];
      return res(200, { values, isLast: true });
    }
    if (method === 'POST' && path === '/rest/api/3/workflows') return res(200, read(opts.gate ? [{ ruleKey: GATE_RULE, parameters: { key: ARI } }] : []));
    if (method === 'POST' && path === '/rest/api/3/workflows/update') return res(200, { workflows: [{ id: 'wf-1' }] });
    return res(404, { errorMessages: [`unexpected ${method} ${path}`] });
  };
  return { http: createHttp(transport, { sleep: async () => undefined }), calls };
}

describe('ensureDemoGate', () => {
  it('adds the gate to the demo project workflow', async () => {
    const { http, calls } = site({});
    expect(await ensureDemoGate(http, '10001', ARI)).toEqual({ result: 'added', workflow: WF, transitions: ['Done'] });
    expect(calls.filter((c) => c.path === '/rest/api/3/workflows/update')).toHaveLength(1);
  });

  it('does not write when the gate is already there', async () => {
    const { http, calls } = site({ gate: true });
    expect((await ensureDemoGate(http, '10001', ARI)).result).toBe('present');
    expect(calls.some((c) => c.path === '/rest/api/3/workflows/update')).toBe(false);
  });

  it('refuses a workflow scheme that other projects use', async () => {
    const { http, calls } = site({ schemeProjects: ['10001', '10002'] });
    await expect(ensureDemoGate(http, '10001', ARI)).rejects.toThrow(/other projects/);
    expect(calls.some((c) => c.path === '/rest/api/3/workflows/update')).toBe(false);
  });

  it('refuses a workflow that another scheme also uses', async () => {
    const { http, calls } = site({ otherScheme: true });
    await expect(ensureDemoGate(http, '10001', ARI)).rejects.toThrow(/other projects/);
    expect(calls.some((c) => c.path === '/rest/api/3/workflows/update')).toBe(false);
  });
});
