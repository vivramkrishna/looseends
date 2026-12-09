// analyse(snapshot, settings, caseState, decisions) -> Analysis (plan §9.2). Pure and deterministic.
import type {
  ActionType, Analysis, BreakMode, CaseState, ChecklistItem, Finding, OrgSnapshot, OwnedObject, Reason,
  Row, RowDecision, Settings, Tier,
} from '../shared/types';
import { automationRules, objectRules, type RawFinding, type RuleCtx } from './findings/rules';
import { normalize } from './normalize';
import { scoreOf, severityReasons } from './severity';
import { bestEligible, spreadLoad, type SuccessorCtx, type Target } from './successors';
import { computeVerdict, isBlocking, isResolved } from './verdict';
import { ALL_MODES, cmpStr, DEFAULT_SETTINGS, refKey, TIER_RANK, tierOf } from './util';
import { WRITE_ACTIONS } from './plan';

export * from './util';
export { normalize } from './normalize';
export { buildPlan, approvePlan, planItemId, ACTION_RANK, WRITE_ACTIONS } from './plan';
export { computeVerdict, isBlocking, isResolved } from './verdict';
export * from './explain';
export { WEIGHTS } from './severity';
export { POINTS, CONFIDENCE, confidenceOf } from './successors';

export function resolveSettings(partial?: Partial<Settings>): Settings {
  return { ...DEFAULT_SETTINGS, ...partial };
}

function mergeRaw(list: RawFinding[]): RawFinding[] {
  const byKey = new Map<string, RawFinding>();
  for (const r of list) {
    const k = `${refKey(r.ref)}|${r.mode}`;
    const prev = byKey.get(k);
    if (!prev) { byKey.set(k, { ...r, reasons: [...r.reasons], fixActions: [...r.fixActions] }); continue; }
    const winner = r.base > prev.base ? { ...r, reasons: [...r.reasons], fixActions: [...r.fixActions] } : prev;
    const loser = winner === prev ? r : prev;
    for (const reason of loser.reasons) {
      if (!winner.reasons.some((x) => x.code === reason.code)) winner.reasons.push({ ...reason, points: 0 });
    }
    for (const fa of loser.fixActions) {
      if (!winner.fixActions.some((x) => refKey(x.ref) === refKey(fa.ref) && x.action === fa.action && x.detail === fa.detail)) winner.fixActions.push(fa);
    }
    byKey.set(k, winner);
  }
  return [...byKey.values()];
}

function checklistFor(findings: Finding[], snapshot: OrgSnapshot): ChecklistItem[] {
  const site = snapshot.siteUrl.replace(/\/$/, '');
  const boards = findings.filter((f) => f.surface === 'J5').sort((a, b) => cmpStr(a.ref.id, b.ref.id));
  const items: ChecklistItem[] = boards.map((b) => ({
    key: `J6:${b.ref.id}`, surface: 'J6', required: true,
    title: `Check the board administrators of "${b.title}" (no API: Board settings → General → Administrators)`,
    url: b.url || `${site}/jira/boards/${b.ref.id}`,
  }));
  items.push(
    { key: 'M1', surface: 'M1', required: true, title: 'API tokens, webhooks, OAuth connection owners, Bitbucket repositories and third-party integrations owned by the person' },
    { key: 'X4', surface: 'X4', required: true, title: 'On-call schedules and escalation policies (JSM Operations) that include the person' },
  );
  return items;
}

export function analyse(
  snapshot: OrgSnapshot, settingsIn?: Partial<Settings>, caseStateIn?: CaseState, decisions: Record<string, RowDecision> = {},
): Analysis {
  const settings = resolveSettings(settingsIn);
  const caseState: CaseState = caseStateIn ?? { caseId: 'preview' };
  const idx = normalize(snapshot);
  const ctx: RuleCtx = { leaverId: snapshot.leaver.accountId, snapshot, idx, settings };
  const today = (caseState.today ?? snapshot.takenAt).slice(0, 10);

  // Graph-only surfaces disappear when the graph is off (REST-only mode).
  const objects = settings.useGraph ? idx.objects : idx.objects.filter((o) => !(o.sources.length === 1 && o.sources[0] === 'GRAPH'));
  const raw = mergeRaw([...objects.flatMap((o) => objectRules(o, ctx)), ...automationRules(ctx)]);

  const sevInput = caseState.lastDay ? { today, lastDay: caseState.lastDay } : { today };
  const findings: Finding[] = raw.map((r) => {
    const reasons: Reason[] = [...r.reasons, ...severityReasons(r, ctx, sevInput)];
    const severity = scoreOf(reasons);
    return {
      ref: r.ref, surface: r.surface, title: r.title, url: r.url, mode: r.mode,
      severity, tier: tierOf(severity), reasons, sources: r.sources, fix: r.fix, fixActions: r.fixActions,
    };
  }).sort((a, b) => cmpStr(refKey(a.ref), refKey(b.ref)) || cmpStr(a.mode, b.mode));

  // Rows: one per object a fix acts on (or the finding's own object when there is no fix action).
  const rowMap = new Map<string, Row>();
  for (const f of findings) {
    const targets = f.fixActions.length > 0 ? f.fixActions : [{ ref: f.ref, action: undefined as ActionType | undefined }];
    for (const t of targets) {
      const key = refKey(t.ref);
      const obj = idx.byKey.get(key);
      let row = rowMap.get(key);
      if (!row) {
        row = {
          key, ref: t.ref, title: obj?.title ?? f.title, url: obj?.url ?? f.url, maxSeverity: 0,
          findings: [], actions: [], suggestions: [], defaultDecision: 'NONE',
        };
        const scope = obj?.projectKey ?? obj?.spaceKey ?? obj?.shares?.find((s) => s.type === 'project')?.id;
        if (scope) row.scope = scope;
        rowMap.set(key, row);
      }
      row.maxSeverity = Math.max(row.maxSeverity, f.severity);
      if (!row.findings.some((x) => x.refKey === refKey(f.ref) && x.mode === f.mode)) row.findings.push({ refKey: refKey(f.ref), mode: f.mode, surface: f.surface });
      if (t.action && !row.actions.some((a) => a.action === t.action && a.detail === ('detail' in t ? t.detail : undefined))) {
        const action: Row['actions'][number] = { action: t.action };
        if ('detail' in t && t.detail !== undefined) action.detail = t.detail;
        row.actions.push(action);
      }
    }
  }
  const rows = [...rowMap.values()].sort((a, b) => cmpStr(a.key, b.key));
  for (const row of rows) {
    row.findings.sort((a, b) => cmpStr(a.refKey, b.refKey) || cmpStr(a.mode, b.mode));
    row.actions.sort((a, b) => cmpStr(a.action, b.action) || cmpStr(a.detail ?? '', b.detail ?? ''));
  }

  // Successors for rows with writes or knowledge findings.
  const sctx: SuccessorCtx = { snapshot, idx, settings };
  if (caseState.managerId) sctx.managerId = caseState.managerId;
  const needsSuccessor = (row: Row) => row.actions.some((a) => WRITE_ACTIONS.includes(a.action)) || row.findings.some((f) => f.mode === 'KNOWLEDGE');
  const targets: Array<Target & { severity: number }> = rows.filter(needsSuccessor).map((row) => {
    const obj = idx.byKey.get(row.key);
    const related = [...new Map(row.findings
      .map((f) => idx.byKey.get(f.refKey))
      .filter((o): o is OwnedObject => !!o && o !== obj)
      .map((o) => [refKey(o.ref), o])).values()];
    const t: Target & { severity: number } = { key: row.key, related, actions: row.actions.map((a) => a.action), severity: row.maxSeverity };
    if (obj) t.obj = obj;
    return t;
  });
  const suggestions = spreadLoad(targets, sctx, decisions);
  for (const row of rows) {
    if (!needsSuccessor(row)) continue;
    row.suggestions = suggestions[row.key] ?? [];
    const best = bestEligible(row.suggestions);
    row.defaultDecision = !best ? 'PICK' : best.confidence === 'LOW' ? 'WALKTHROUGH' : 'TRANSFER';
  }

  const checklist = checklistFor(findings, snapshot);
  const verdict = computeVerdict(snapshot, findings, checklist, caseState, settings);

  const byMode = Object.fromEntries(ALL_MODES.map((m) => [m, 0])) as Record<BreakMode, number>;
  const maxTier = new Map<string, number>();
  for (const m of ALL_MODES) byMode[m] = new Set(findings.filter((f) => f.mode === m).map((f) => refKey(f.ref))).size;
  for (const f of findings) {
    const k = refKey(f.ref);
    maxTier.set(k, Math.max(maxTier.get(k) ?? 0, TIER_RANK[f.tier]));
  }
  const byTier = Object.fromEntries((Object.keys(TIER_RANK) as Tier[]).map((t) => [t, 0])) as Record<Tier, number>;
  const rankToTier = new Map(Object.entries(TIER_RANK).map(([t, r]) => [r, t as Tier]));
  for (const r of maxTier.values()) byTier[rankToTier.get(r)!] += 1;
  const blocking = new Set(findings.filter((f) => isBlocking(f, settings) && !isResolved(f, caseState.planItems ?? [])).map((f) => refKey(f.ref))).size;
  const headline = {
    total: maxTier.size,
    byMode,
    byTier,
    blocking,
    critical: [...maxTier.values()].filter((t) => t === TIER_RANK.critical).length,
    unknownSurfaces: snapshot.coverage.filter((c) => c.surface !== 'J6' && c.status !== 'complete' && !c.notApplicable).length,
    checklist: checklist.length,
  };

  const sortedSuggestions: Record<string, typeof suggestions[string]> = {};
  for (const k of Object.keys(suggestions).sort(cmpStr)) sortedSuggestions[k] = suggestions[k]!;
  return { findings, rows, suggestions: sortedSuggestions, checklist, verdict, headline };
}
