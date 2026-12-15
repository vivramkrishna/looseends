// Templated sentences. Names and numbers come only from the snapshot and analysis.
import type {
  Analysis, BreakMode, CaseState, Finding, OrgSnapshot, Reason, Settings, Suggestion,
} from '../shared/types';
import { nameOf } from './util';

const MODE_TEXT: Record<BreakMode, string> = {
  BREAKS: 'stops working',
  LOCKS: 'nobody else can change it',
  DARK: 'nobody else can see it',
  MISROUTES: 'new work meant for them goes to someone else',
  ORPHANS: 'keeps working with no owner',
  KNOWLEDGE: 'only they know it',
  STALE: 'still names them',
};

export function headlineSentence(a: Analysis, name: string, youForm = false, movingFrom?: string[]): string {
  const who = youForm ? 'you were' : `${name} were`;
  const n = a.headline.total;
  const things = n === 1 ? 'thing' : 'things';
  const critical = a.headline.critical ? ` (${a.headline.critical} critical)` : '';
  if (movingFrom?.length) {
    const where = movingFrom.join(', ');
    return n === 0 ? `${name} holds nothing in ${where} that needs a new owner.` : `${name} holds ${n} ${things} in ${where} that ${n === 1 ? 'needs' : 'need'} a new owner before the move${critical}.`;
  }
  if (n === 0) return `Nothing breaks if ${youForm ? 'you leave' : `${name} leaves`}.`;
  return `If ${who} deactivated today, ${n} ${things} would break, lock or go dark${critical}.`;
}

export function rowSentence(f: Finding, snapshot: OrgSnapshot, lastDay?: string): string {
  const name = snapshot.leaver.displayName;
  const when = lastDay ? `after ${lastDay}` : 'after deactivation';
  switch (f.mode) {
    case 'LOCKS':
      if (f.surface === 'C4') return `${f.title}: ${name} is the only named space admin. Nobody else can change its permissions ${when}.`;
      if (f.surface === 'J11') return `${f.title}: ${name} is the only member. Nobody else can do what this role allows ${when}.`;
      return `${f.title}: locked to ${name} only. Nobody else can change it ${when}.`;
    case 'DARK': return `${f.title}: visible to ${name} only. Nobody else can see it ${when}.`;
    case 'BREAKS': return `${f.title}: ${f.reasons[0]?.text ?? 'stops working'}. It stops working ${when}.`;
    case 'MISROUTES': {
      const why = `${f.title}: ${f.reasons[0]?.text ?? 'routes work to them'}.`;
      // Observed on a live site (15 Dec 2026): with the component lead deactivated, Jira silently falls back to the
      // project's default assignee, so new work lands on whoever that is rather than on the right person.
      if (f.surface === 'J8') return `${why} ${when[0]!.toUpperCase()}${when.slice(1)}, new work stops reaching ${name} and silently falls back to the project's default assignee.`;
      return `${why} ${when[0]!.toUpperCase()}${when.slice(1)}, new work meant for ${name} goes to someone else, or to nobody.`;
    }
    default: return `${f.title}: ${f.reasons[0]?.text ?? MODE_TEXT[f.mode]}.`;
  }
}

export function successorSentence(s: Suggestion, snapshot: OrgSnapshot): string {
  const why = s.reasons.filter((r) => (r.points ?? 0) > 0).map((r) => r.text).join(', ');
  return `${nameOf(snapshot, s.accountId)}: ${why || 'no evidence'} (${s.points} points, ${s.confidence.toLowerCase()}).`;
}

export function verdictSentence(a: Analysis): string {
  const v = a.verdict;
  const first = v.reasons[0]?.text ?? '';
  switch (v.value) {
    case 'READY': return `Ready: ${first}.`;
    case 'NOT_READY': return `Not ready: ${first}.`;
    default: return `Cannot determine: ${v.reasons.map((r) => r.text).join('; ')}.`;
  }
}

export function reasonTooltip(f: Finding): string {
  return `${f.tier[0]!.toUpperCase()}${f.tier.slice(1)} (${f.severity}): ${f.reasons.map((r) => `${r.text} ${r.points !== undefined && r.points >= 0 ? '+' : ''}${r.points ?? 0}`).join(', ')}`;
}

/** Resolve a Reason.factRef to the fact it points at (I-4). Returns undefined when it does not resolve. */
export function resolveFactRef(factRef: string, snapshot: OrgSnapshot, caseState?: CaseState, settings?: Settings): unknown {
  const [kind, rest = ''] = splitOnce(factRef, ':');
  switch (kind) {
    case 'obj': {
      // obj:<surface>:<id>[.<path>] — ids may contain dots, so match the longest known refKey prefix.
      const obj = snapshot.objects
        .filter((o) => rest === `${o.ref.surface}:${o.ref.id}` || rest.startsWith(`${o.ref.surface}:${o.ref.id}.`))
        .sort((a, b) => b.ref.id.length - a.ref.id.length)[0];
      if (!obj) return undefined;
      const path = rest.slice(`${obj.ref.surface}:${obj.ref.id}`.length + 1);
      if (!path) return obj;
      return walk(obj, path);
    }
    case 'act': {
      const [id, path = ''] = splitOnce(rest, '.');
      const a = snapshot.activity[id];
      return a && path ? walk(a, path) : a;
    }
    case 'cov': return snapshot.coverage.find((c) => c.surface === rest);
    case 'auto': return snapshot.automation?.rules.find((r) => r.ruleId === rest);
    case 'members': return snapshot.projectMembers?.[rest];
    case 'case': return rest === 'managerId' ? caseState?.managerId : undefined;
    case 'settings': return rest === 'defaultSuccessor' ? settings?.defaultSuccessor : undefined;
    default: return undefined;
  }
}

function splitOnce(s: string, sep: string): [string, string?] {
  const i = s.indexOf(sep);
  return i < 0 ? [s] : [s.slice(0, i), s.slice(i + 1)];
}

function walk(root: unknown, path: string): unknown {
  let cur: unknown = root;
  for (const part of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export function allReasons(a: Analysis): Reason[] {
  return [
    ...a.findings.flatMap((f) => f.reasons),
    ...Object.values(a.suggestions).flatMap((list) => list.flatMap((s) => s.reasons)),
    ...a.verdict.reasons,
  ];
}

/** One line for the issue panel: the same "block deactivation" count the gate uses; zero counts left out. */
export function panelSummary(h: { total: number; blocking: number }, c: { toFix: number; done: number; manual: number }): string {
  const parts = [`${h.total} flagged`, h.blocking ? `${h.blocking} block deactivation` : 'nothing blocks deactivation'];
  if (c.done) parts.push(`${c.done} moved and checked`);
  if (c.toFix) parts.push(`${c.toFix} to do`);
  if (c.manual) parts.push(`${c.manual} by hand`);
  return parts.join(' · ');
}
