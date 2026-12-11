// "Try it in 3 minutes": the judge guide on the Cases tab. Pure: the resolver gathers the facts, this decides
// what each step says and whether it is done. The same steps and wording are in docs/JUDGES.md.
import { PRODUCT_NAME } from '../shared/brand';

/** Small markers written when someone tries a step (KVS keys below); never personal data beyond the demo ticket key. */
export const GUIDE_GATE = 'guide:gate';
export const GUIDE_ROVO = 'guide:rovo';
export const GUIDE_CHECK = 'guide:check';
/** Set when "Add the gate for me" put the validator on the demo workflow (or found it there). */
export const GUIDE_GATE_ON = 'guide:gate-on';

export interface GuideFacts {
  seedComplete: boolean;
  demoScanned: boolean;
  leaverName?: string;
  ticketKey?: string;
  gate?: { at: string; key: string; blocked: boolean };
  gateOnWorkflow?: { at: string; workflow: string };
  rovo?: { at: string };
  check?: { at: string; found: number; expected: number };
}

export type GuideKey = 'demo' | 'case' | 'gate' | 'rovo' | 'check';
export interface GuideStep { key: GuideKey; title: string; detail: string; state: 'done' | 'next' | 'todo'; optional?: boolean }

export const rovoPrompt = (name?: string) => `Is ${name ?? 'the demo leaver'} ready to be deactivated? What would break?`;

export function judgeGuide(f: GuideFacts): GuideStep[] {
  const who = f.leaverName ?? 'the demo leaver';
  const ticket = f.ticketKey ?? 'the offboarding ticket';
  const steps: Array<Omit<GuideStep, 'state'> & { done: boolean }> = [
    {
      key: 'demo', done: f.seedComplete,
      title: 'Load the demo data',
      detail: 'About a minute. It creates a small project and space owned by you, so you play the person leaving.',
    },
    {
      key: 'case', done: f.seedComplete && f.demoScanned,
      title: 'Open the demo case',
      detail: `Read the headline: what breaks, locks or goes dark if ${who} were deactivated today, and why each row matters.`,
    },
    {
      key: 'gate', done: !!f.gate?.blocked,
      title: `Try to close ${ticket}`,
      detail: f.gateOnWorkflow
        ? `The gate is on "${f.gateOnWorkflow.workflow}". Move the ticket to Done: ${PRODUCT_NAME} blocks it while ${who} still holds things that would break.`
        : `Move the ticket to Done. ${PRODUCT_NAME} blocks it while ${who} still holds things that would break. If it moves, the gate is not on the workflow yet: press Add the gate for me (it changes only the demo project's own workflow), or add "${PRODUCT_NAME} - offboarding is ready" under project settings → Workflows → Done transition → Validate details.`,
    },
    {
      key: 'rovo', done: !!f.rovo, optional: true,
      title: `Optional, if your site has Rovo: ask the ${PRODUCT_NAME} agent`,
      detail: 'Open Rovo chat, pick the agent and paste the question below. It answers from the same engine, read-only.',
    },
    {
      key: 'check', done: !!f.check && f.check.expected > 0 && f.check.found >= f.check.expected,
      title: 'Run the live check',
      detail: f.check
        ? `Last run: ${f.check.found} of ${f.check.expected} planted problems found.`
        : 'Compares the scan with every problem the demo planted, so you can see nothing was missed.',
    },
  ];
  const next = steps.findIndex((s) => !s.done && !s.optional);
  return steps.map(({ done, ...s }, i) => ({ ...s, state: done ? 'done' : i === next ? 'next' : 'todo' }));
}

/** Every required step is done (optional ones, like Rovo, don't hold the guide back). */
export const guideComplete = (steps: GuideStep[]) => steps.every((s) => s.state === 'done' || s.optional);
