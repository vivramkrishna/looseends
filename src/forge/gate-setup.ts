// "Add the gate for me" (judge guide step 3): puts the Loose Ends validator on the demo project's Done
// transitions, so a judge doesn't have to find it in the workflow editor. It only ever touches a workflow that
// belongs to the demo project alone; a workflow shared with any other project is refused, not edited.
// The read and write shapes are Jira's workflows API (POST /rest/api/3/workflows and /workflows/update),
// checked against northwind-ops on 11 Dec 2026 with /workflows/update/validation (no errors).
import { type Http, p } from './http';

export const GATE_MODULE = 'looseends-ready-gate';
/** How Jira names a Forge workflow validator in a workflow's rules. */
export const GATE_RULE = 'forge:expression-validator';

/** The validator's id: the same app and environment as the calling module, with the gate's module key. */
export function gateAri(localId: string | undefined): string | undefined {
  const m = /^(ari:cloud:ecosystem::extension\/[0-9a-f-]{36}\/[0-9a-f-]{36})\/static\//.exec(localId ?? '');
  return m ? `${m[1]}/static/${GATE_MODULE}` : undefined;
}

interface Rule { ruleKey: string; parameters?: Record<string, unknown>; id?: string }
interface Transition { id: string; name: string; type: string; toStatusReference: string; validators: Rule[]; [k: string]: unknown }
interface Status { id: string; name: string; statusCategory: string; statusReference: string; description?: string }
interface Workflow { id: string; name: string; version: unknown; statuses: unknown[]; transitions: Transition[]; startPointLayout?: unknown; description?: string }
export interface WorkflowRead { statuses: Status[]; workflows: Workflow[] }
export interface WorkflowUpdate {
  statuses: Status[];
  workflows: Array<{ id: string; version: unknown; statuses: unknown[]; transitions: Transition[]; startPointLayout?: unknown; description?: string }>;
}

export type GatePlan = { kind: 'present' } | { kind: 'none' } | { kind: 'add'; payload: WorkflowUpdate; transitions: string[] };

/** Pure: what to change so every transition into a done status runs the gate. */
export function addGate(read: WorkflowRead, ari: string): GatePlan {
  const w = read.workflows[0];
  if (!w) return { kind: 'none' };
  const done = new Set(read.statuses.filter((s) => s.statusCategory === 'DONE').map((s) => s.statusReference));
  const into = w.transitions.filter((t) => t.type !== 'INITIAL' && done.has(t.toStatusReference));
  if (into.length === 0) return { kind: 'none' };
  const has = (t: Transition) => t.validators.some((v) => v.ruleKey === GATE_RULE && v.parameters?.key === ari);
  const missing = into.filter((t) => !has(t));
  if (missing.length === 0) return { kind: 'present' };
  const ids = new Set(missing.map((t) => t.id));
  const transitions = w.transitions.map((t) => (ids.has(t.id) ? { ...t, validators: [...t.validators, { ruleKey: GATE_RULE, parameters: { key: ari, config: '' } }] } : t));
  return {
    kind: 'add',
    transitions: missing.map((t) => t.name),
    payload: {
      statuses: read.statuses.map(({ id, name, statusCategory, statusReference, description }) => ({ id, name, statusCategory, statusReference, ...(description !== undefined ? { description } : {}) })),
      workflows: [{ id: w.id, version: w.version, statuses: w.statuses, transitions, startPointLayout: w.startPointLayout, description: w.description ?? '' }],
    },
  };
}

export class GateSetupError extends Error {}

interface SchemeRef { id: number; defaultWorkflow?: string; issueTypeMappings?: Record<string, string> }
const workflowsOf = (s: SchemeRef) => [s.defaultWorkflow, ...Object.values(s.issueTypeMappings ?? {})].filter((x): x is string => !!x);

/** Add the gate to the demo project's workflow (as the admin). Refuses anything another project uses. */
export async function ensureDemoGate(http: Http, projectId: string, ari: string): Promise<{ result: 'added' | 'present'; workflow: string; transitions: string[] }> {
  const mine = await http.json<{ values: Array<{ projectIds: string[]; workflowScheme: SchemeRef }> }>('jira', 'GET', p`/rest/api/3/workflowscheme/project?projectId=${projectId}`);
  const entry = mine.values[0];
  if (!entry) throw new GateSetupError('The demo project has no workflow scheme.');
  const names = [...new Set(workflowsOf(entry.workflowScheme))];
  if (names.length !== 1) throw new GateSetupError('The demo project uses more than one workflow; add the gate in the workflow editor.');
  const shared = () => new GateSetupError(`"${names[0]}" is used by other projects too, so Loose Ends won't change it. Add the gate in the workflow editor.`);
  if (entry.projectIds.some((id) => String(id) !== String(projectId))) throw shared();
  // The same workflow can sit in another scheme too; look through every scheme (bounded).
  for (let startAt = 0, page = 0; page < 20; page++) {
    const r = await http.json<{ values: SchemeRef[]; isLast?: boolean; total?: number }>('jira', 'GET', `/rest/api/3/workflowscheme?startAt=${startAt}&maxResults=50`);
    if (r.values.some((s) => s.id !== entry.workflowScheme.id && workflowsOf(s).includes(names[0]!))) throw shared();
    startAt += r.values.length;
    if (r.isLast !== false || r.values.length === 0) break;
  }
  const read = await http.json<WorkflowRead>('jira', 'POST', '/rest/api/3/workflows', { workflowNames: names });
  const plan = addGate(read, ari);
  if (plan.kind === 'none') throw new GateSetupError(`"${names[0]}" has no transition into a done status.`);
  if (plan.kind === 'present') return { result: 'present', workflow: names[0]!, transitions: [] };
  await http.json('jira', 'POST', '/rest/api/3/workflows/update', plan.payload);
  return { result: 'added', workflow: names[0]!, transitions: plan.transitions };
}
