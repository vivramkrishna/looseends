// Readiness verdict (plan §9.8). Ordered rules, first match wins.
import type {
  CaseState, ChecklistItem, Coverage, Finding, OrgSnapshot, PlanItem, Reason, Settings, Verdict,
} from '../shared/types';
import { BLOCKING_MODES, P0_SURFACES, refKey, SURFACE_NAMES, TIER_RANK } from './util';

export function isBlocking(f: Finding, settings: Settings): boolean {
  if (BLOCKING_MODES.includes(f.mode)) return TIER_RANK[f.tier] >= TIER_RANK.medium;
  return f.mode === 'KNOWLEDGE' && settings.blockOnCriticalKnowledge && f.tier === 'critical';
}

const same = (p: PlanItem, ref: { surface: string; id: string }, action: string, detail?: string) =>
  p.ref.surface === ref.surface && p.ref.id === ref.id && p.action === action && (p.detail ?? '') === (detail ?? '');

/** A finding is resolved when every fix action is VERIFIED, or a KEEP / NOT_NEEDED with a reason covers it. */
export function isResolved(f: Finding, items: PlanItem[]): boolean {
  if (f.fixActions.length > 0 && f.fixActions.every((fa) => items.some((p) => same(p, fa.ref, fa.action, fa.detail) && p.state === 'VERIFIED'))) {
    return true;
  }
  const covering = new Set([refKey(f.ref), ...f.fixActions.map((fa) => refKey(fa.ref))]);
  return items.some((p) => (p.action === 'KEEP' || p.action === 'NOT_NEEDED') && !!p.reason?.trim() && covering.has(refKey(p.ref)));
}

export function coverageOk(c: Coverage | undefined): boolean {
  return !!c && (c.status === 'complete' || c.notApplicable === true);
}

export function computeVerdict(
  snapshot: OrgSnapshot, findings: Finding[], checklist: ChecklistItem[], caseState: CaseState, settings: Settings,
): { value: Verdict; reasons: Reason[] } {
  const att = caseState.attestations ?? {};
  const items = caseState.planItems ?? [];

  // 1. P0 coverage
  const gaps: Reason[] = [];
  for (const s of P0_SURFACES) {
    const c = snapshot.coverage.find((x) => x.surface === s);
    if (coverageOk(c) || att[s]) continue;
    gaps.push({
      code: 'V_COVERAGE', factRef: `cov:${s}`,
      text: c ? `${SURFACE_NAMES[s]} ${c.status}${c.reason ? `: ${c.reason}` : ''}` : `${SURFACE_NAMES[s]} not scanned`,
    });
  }
  if (gaps.length > 0) return { value: 'CANNOT_DETERMINE', reasons: gaps };

  // 2. Automation
  if (!snapshot.automation && !att.J15) {
    return { value: 'CANNOT_DETERMINE', reasons: [{ code: 'V_AUTOMATION', text: 'automation rules not checked: upload the automation export or attest that you checked them' }] };
  }

  // 3. Blocking findings
  const open = findings.filter((f) => isBlocking(f, settings) && !isResolved(f, items));
  if (open.length > 0) {
    const objects = new Set(open.map((f) => refKey(f.ref)));
    const critical = new Set(open.filter((f) => f.tier === 'critical').map((f) => refKey(f.ref)));
    return {
      value: 'NOT_READY',
      reasons: [
        { code: 'V_OPEN', text: `${objects.size} item(s) still break, lock, go dark or misroute${critical.size ? ` (${critical.size} critical)` : ''}` },
        ...open.map((f) => ({ code: 'V_OPEN_ITEM', text: `${f.title}: ${f.mode.toLowerCase()} (${f.tier})`, factRef: f.surface === 'J15' ? `auto:${f.ref.id}` : `obj:${refKey(f.ref)}` })),
      ],
    };
  }

  // 4. Checklist
  if (settings.requireChecklist) {
    const ticks = caseState.checklist ?? {};
    const unticked = checklist.filter((c) => {
      if (!c.required) return false;
      const t = ticks[c.key];
      return !t || (t.state === 'na' && !t.note?.trim());
    });
    if (unticked.length > 0) {
      return { value: 'NOT_READY', reasons: [{ code: 'V_CHECKLIST', text: `${unticked.length} checklist item(s) not ticked` }, ...unticked.map((c) => ({ code: 'V_CHECKLIST_ITEM', text: c.title }))] };
    }
  }

  // 5. Ready
  const verified = items.filter((p) => p.state === 'VERIFIED').length;
  const kept = items.filter((p) => p.action === 'KEEP').length;
  const notNeeded = items.filter((p) => p.action === 'NOT_NEEDED').length;
  const complete = snapshot.coverage.filter((c) => c.status === 'complete').length;
  const reasons: Reason[] = [
    { code: 'V_READY', text: `${verified} moved and checked, ${kept} kept as is, ${notNeeded} not needed` },
    { code: 'V_COVERAGE_SUMMARY', text: `${complete} of ${snapshot.coverage.length} surfaces scanned completely` },
  ];
  if (caseState.verifyScanAt) reasons.push({ code: 'V_VERIFY_SCAN', text: `verify scan ${caseState.verifyScanAt}` });
  return { value: 'READY', reasons };
}
