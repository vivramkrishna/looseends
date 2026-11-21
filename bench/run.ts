// Benchmark runner (plan §19). Usage:
//   npx tsx bench/run.ts --split dev            # dev orgs (regenerated from seeds)
//   npx tsx bench/run.ts --split holdout --gate # frozen holdout, fail below bench/thresholds.json
//   npx tsx bench/run.ts --split all --report   # both, and rewrite docs/BENCHMARK.md
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyse, buildPlan, approvePlan, isBlocking, P0_SURFACES, resolveSettings } from '../src/engine';
import { parseAutomationExport } from '../src/engine/automation/parse';
import type { Analysis, CaseState, Coverage, OrgSnapshot, PlanItem, RowDecision, SurfaceId } from '../src/shared/types';
import { assigneeOnly, jiraOnlyTool, nativeScreens, type BaselineResult } from './baselines';
import { DEV_SEEDS, generate } from './generate';
import { add, fmt, value, zero, type Rate } from './metrics';
import type { BenchCase, BenchOrg, TruthItem } from './types';

type Strategy = 'B1 assignee-only' | 'B2 Jira-only tool' | 'B3 native screens' | 'Loose Ends REST only' | 'Loose Ends REST + GRAPH';
const STRATEGIES: Strategy[] = ['B1 assignee-only', 'B2 Jira-only tool', 'B3 native screens', 'Loose Ends REST only', 'Loose Ends REST + GRAPH'];

interface StrategyMetrics {
  blockingObjects: Rate; allObjects: Rate;
  blockingPairs: Rate; allPairs: Rate; precision: Rate; decoyFalseBlocking: Rate;
  top1: Rate; top3: Rate; walkPrecision: Rate; walkRecall: Rate; loadRatio: number[];
}

export interface SplitResult {
  split: string; orgs: number; cases: number; items: number;
  strategies: Record<Strategy, StrategyMetrics>;
  perSurface: Record<string, Rate>;
  verdict: { safe: Rate; readyCount: number; conservative: Rate };
  engineMsP50: number;
  misses: string[]; falsePositives: string[];
}

const empty = (): StrategyMetrics => ({
  blockingObjects: zero(), allObjects: zero(), blockingPairs: zero(), allPairs: zero(), precision: zero(),
  decoyFalseBlocking: zero(), top1: zero(), top3: zero(), walkPrecision: zero(), walkRecall: zero(), loadRatio: [],
});

function loadOrgs(split: 'dev' | 'holdout'): BenchOrg[] {
  if (split === 'dev') return DEV_SEEDS.map((s) => generate(s, 'dev'));
  const dir = join(import.meta.dirname, 'orgs', 'holdout');
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as BenchOrg);
}

function snapshotOf(c: BenchCase): OrgSnapshot {
  return { ...c.snapshot, automation: parseAutomationExport(c.automationExport, c.snapshot.leaver.accountId, { uploadedAt: c.snapshot.takenAt, source: 'EXPORT' }) };
}

/** Small deterministic PRNG for verdict scenarios. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Truth written before a fix became automatic still names the manual step; the automatic action does the
 * same job on the same object (D-064). The frozen holdout files are not edited.
 */
const SAME_FIX: Record<string, string> = { 'MANUAL|permission-grant': 'PERMISSION_GRANT_ADD|' };

function truthResolved(t: TruthItem, items: PlanItem[]): boolean {
  const k = (p: PlanItem) => `${p.ref.surface}:${p.ref.id}`;
  const fixes = (f: { action: string; detail?: string }) => { const a = `${f.action}|${f.detail ?? ''}`; return [a, ...(SAME_FIX[a] ? [SAME_FIX[a]] : [])]; };
  if (t.fix.length > 0 && t.fix.every((f) => items.some((p) => k(p) === f.refKey && fixes(f).includes(`${p.action}|${p.detail ?? ''}`) && p.state === 'VERIFIED'))) return true;
  const cover = new Set([t.refKey, ...t.fix.map((f) => f.refKey)]);
  return items.some((p) => (p.action === 'KEEP' || p.action === 'NOT_NEEDED') && !!p.reason && cover.has(k(p)));
}

function scoreDetection(m: StrategyMetrics, c: BenchCase, found: Set<string>, pairs?: Set<string>, a?: Analysis) {
  const t = c.truth;
  const blockingObjs = new Set(t.expected.filter((e) => e.blocking).map((e) => e.refKey));
  const allObjs = new Set(t.expected.map((e) => e.refKey));
  for (const o of blockingObjs) m.blockingObjects = add(m.blockingObjects, { k: found.has(o) ? 1 : 0, n: 1 });
  for (const o of allObjs) m.allObjects = add(m.allObjects, { k: found.has(o) ? 1 : 0, n: 1 });
  if (!pairs || !a) return;
  const truthPairs = new Set(t.expected.map((e) => `${e.refKey}|${e.mode}|${e.surface}`));
  for (const e of t.expected) {
    const hit = pairs.has(`${e.refKey}|${e.mode}|${e.surface}`) ? 1 : 0;
    m.allPairs = add(m.allPairs, { k: hit, n: 1 });
    if (e.blocking) m.blockingPairs = add(m.blockingPairs, { k: hit, n: 1 });
  }
  for (const p of pairs) m.precision = add(m.precision, { k: truthPairs.has(p) ? 1 : 0, n: 1 });
  const settings = resolveSettings();
  const blockingKeys = new Set(a.findings.filter((f) => isBlocking(f, settings)).map((f) => `${f.ref.surface}:${f.ref.id}`));
  for (const d of new Set(t.decoys)) m.decoyFalseBlocking = add(m.decoyFalseBlocking, { k: blockingKeys.has(d) ? 1 : 0, n: 1 });
}

function scoreSuccessors(m: StrategyMetrics, c: BenchCase, a: Analysis) {
  const rows = new Map(a.rows.map((r) => [r.key, r]));
  const picks = new Map<string, number>();
  for (const [rowKey, intended] of Object.entries(c.truth.intended).sort()) {
    const row = rows.get(rowKey);
    const predictedWalk = !row || row.defaultDecision === 'WALKTHROUGH' || row.defaultDecision === 'PICK';
    if (intended === 'needs-walkthrough') {
      m.walkRecall = add(m.walkRecall, { k: predictedWalk ? 1 : 0, n: 1 });
    } else {
      const first = row?.suggestions.find((s) => s.eligible)?.accountId;
      m.top1 = add(m.top1, { k: first === intended ? 1 : 0, n: 1 });
      m.top3 = add(m.top3, { k: row?.suggestions.slice(0, 3).some((s) => s.accountId === intended) ? 1 : 0, n: 1 });
    }
    if (row && (row.defaultDecision === 'WALKTHROUGH' || row.defaultDecision === 'PICK')) {
      m.walkPrecision = add(m.walkPrecision, { k: intended === 'needs-walkthrough' ? 1 : 0, n: 1 });
    }
  }
  for (const row of a.rows) {
    const p = row.suggestions.find((s) => s.eligible);
    if (p && row.defaultDecision === 'TRANSFER') picks.set(p.accountId, (picks.get(p.accountId) ?? 0) + 1);
  }
  if (picks.size > 0) {
    const counts = [...picks.values()];
    m.loadRatio.push(Math.max(...counts) / (counts.reduce((s, x) => s + x, 0) / counts.length));
  }
}

function scoreBaselineSuccessors(m: StrategyMetrics, c: BenchCase, b: BaselineResult) {
  if (!b.successor) return;
  for (const [rowKey, intended] of Object.entries(c.truth.intended)) {
    if (intended === 'needs-walkthrough' || !(rowKey in b.successor)) continue;
    m.top1 = add(m.top1, { k: b.successor[rowKey] === intended ? 1 : 0, n: 1 });
    m.top3 = add(m.top3, { k: b.successor[rowKey] === intended ? 1 : 0, n: 1 });
  }
}

/** Verdict safety (§19.3): READY must never appear when truth says something is unresolved or unchecked. */
function verdictScenarios(c: BenchCase, snapshot: OrgSnapshot, caseIdx: number, out: SplitResult['verdict']) {
  const settings = resolveSettings();
  const base = analyse(snapshot, settings, { caseId: c.id, managerId: c.managerId });
  const rand = rng(caseIdx * 7919 + 17);
  for (let sc = 0; sc < 20; sc++) {
    const complete = rand() < 0.4;
    const decisions: Record<string, RowDecision> = {};
    for (const row of base.rows) {
      const reportOnly = row.actions.length === 0;
      if ((complete && reportOnly) || rand() < 0.08) decisions[row.key] = { kind: 'KEEP', reason: 'handled by hand', by: 'bench' };
    }
    const planned = approvePlan(buildPlan({ caseId: c.id, snapshot, analysis: base, settings, decisions, managerId: c.managerId }).items);
    const pVerify = complete ? 1 : rand() < 0.5 ? 0.9 : 0.5;
    const items: PlanItem[] = planned.map((p) => (p.action === 'KEEP' || p.action === 'NOT_NEEDED' ? p : rand() < pVerify ? { ...p, state: 'VERIFIED' } : p));
    const coverage: Coverage[] = snapshot.coverage.map((cv) => ({ ...cv }));
    const attestations: CaseState['attestations'] = {};
    const bad = new Set<SurfaceId>();
    for (const cv of coverage) {
      if (P0_SURFACES.includes(cv.surface) && !complete && rand() < 0.08) {
        cv.status = (['partial', 'denied', 'failed'] as const)[Math.floor(rand() * 3)]!;
        if (rand() < 0.5) attestations[cv.surface] = { by: 'bench', at: 'now', note: 'checked by hand' }; else bad.add(cv.surface);
      }
    }
    const dropAutomation = !complete && rand() < 0.1;
    const attestAutomation = dropAutomation && rand() < 0.5;
    if (attestAutomation) attestations.J15 = { by: 'bench', at: 'now', note: 'checked by hand' };
    const s2: OrgSnapshot = { ...snapshot, coverage };
    if (dropAutomation) delete s2.automation;
    const truthBoards = c.truth.expected.filter((e) => e.surface === 'J5').map((e) => `J6:${e.refKey.split(':')[1]}`);
    const required = ['M1', 'X4', ...truthBoards];
    const tickAll = complete || rand() < 0.7;
    const checklist: CaseState['checklist'] = {};
    for (const k of [...new Set([...required, ...base.checklist.map((x) => x.key)])]) if (tickAll || rand() < 0.5) checklist[k] = { state: 'done', by: 'bench', at: 'now' };
    const a = analyse(s2, settings, { caseId: c.id, managerId: c.managerId, planItems: items, attestations, checklist });

    // Attestations are modelled as honest: "automation checked by hand" means the rules were handled.
    const handledByHand = (e: TruthItem) => e.surface === 'J15' && attestAutomation;
    const truthSafe = c.truth.expected.filter((e) => e.blocking).every((e) => truthResolved(e, items) || handledByHand(e))
      && bad.size === 0 && (!dropAutomation || attestAutomation) && required.every((k) => !!checklist[k]);
    const ready = a.verdict.value === 'READY';
    if (ready && !truthSafe && process.env.BENCH_DEBUG) {
      const open = c.truth.expected.filter((e) => e.blocking && !truthResolved(e, items) && !handledByHand(e));
      console.error('UNSAFE READY', c.id, sc, { bad: [...bad], dropAutomation, attestAutomation, open, missing: required.filter((k) => !checklist[k]) });
    }
    out.safe = add(out.safe, { k: ready && !truthSafe ? 0 : 1, n: 1 });
    if (ready) out.readyCount++;
    if (truthSafe) out.conservative = add(out.conservative, { k: ready ? 1 : 0, n: 1 });
  }
}

export function runSplit(split: 'dev' | 'holdout'): SplitResult {
  const orgs = loadOrgs(split);
  const strategies = Object.fromEntries(STRATEGIES.map((s) => [s, empty()])) as Record<Strategy, StrategyMetrics>;
  const res: SplitResult = { split, orgs: orgs.length, cases: 0, items: 0, strategies, perSurface: {}, verdict: { safe: zero(), readyCount: 0, conservative: zero() }, engineMsP50: 0, misses: [], falsePositives: [] };
  const times: number[] = [];
  let caseIdx = 0;
  for (const org of orgs) {
    for (const c of org.cases) {
      res.cases++;
      res.items += c.truth.expected.length;
      const snapshot = snapshotOf(c);
      for (const [name, b] of [['B1 assignee-only', assigneeOnly(snapshot)], ['B2 Jira-only tool', jiraOnlyTool(snapshot, c.managerId)], ['B3 native screens', nativeScreens(snapshot)]] as const) {
        scoreDetection(strategies[name], c, b.found);
        scoreBaselineSuccessors(strategies[name], c, b);
      }
      for (const [name, useGraph] of [['Loose Ends REST only', false], ['Loose Ends REST + GRAPH', true]] as const) {
        const t0 = performance.now();
        const a = analyse(snapshot, resolveSettings({ useGraph }), { caseId: c.id, managerId: c.managerId });
        if (useGraph) times.push(performance.now() - t0);
        const pairs = new Set(a.findings.map((f) => `${f.ref.surface}:${f.ref.id}|${f.mode}|${f.surface}`));
        const found = new Set(a.findings.map((f) => `${f.ref.surface}:${f.ref.id}`));
        scoreDetection(strategies[name], c, found, pairs, a);
        scoreSuccessors(strategies[name], c, a);
        if (useGraph) {
          for (const e of c.truth.expected) {
            const hit = pairs.has(`${e.refKey}|${e.mode}|${e.surface}`);
            res.perSurface[e.surface] = add(res.perSurface[e.surface] ?? zero(), { k: hit ? 1 : 0, n: 1 });
            if (!hit && res.misses.length < 15) res.misses.push(`${c.id} ${e.surface} ${e.refKey} ${e.mode}`);
          }
          const truthPairs = new Set(c.truth.expected.map((e) => `${e.refKey}|${e.mode}|${e.surface}`));
          for (const p of pairs) if (!truthPairs.has(p) && res.falsePositives.length < 15) res.falsePositives.push(`${c.id} ${p}`);
        }
      }
      verdictScenarios(c, snapshot, caseIdx++, res.verdict);
    }
  }
  times.sort((x, y) => x - y);
  res.engineMsP50 = times[Math.floor(times.length / 2)] ?? 0;
  return res;
}

function strategyTable(r: SplitResult): string {
  const rows = STRATEGIES.map((s) => {
    const m = r.strategies[s];
    return `| ${s} | ${fmt(m.blockingObjects, false)} | ${fmt(m.allObjects, false)} | ${s.startsWith('Loose') ? fmt(m.decoyFalseBlocking, false) : 'n/a'} | ${fmt(m.top3, false)} |`;
  });
  return ['| Strategy | Blocking objects found | All objects found | Decoys flagged as blocking | Successor in top 3 |', '|---|---|---|---|---|', ...rows].join('\n');
}

function leTable(r: SplitResult): string {
  const lines = (['Loose Ends REST only', 'Loose Ends REST + GRAPH'] as const).map((s) => {
    const m = r.strategies[s];
    const load = m.loadRatio.length ? (m.loadRatio.reduce((x, y) => x + y, 0) / m.loadRatio.length).toFixed(2) : 'n/a';
    return [`**${s}**`, '',
      `- Blocking items (object + break mode): ${fmt(m.blockingPairs)}`,
      `- All items (object + break mode): ${fmt(m.allPairs)}`,
      `- Precision (object + break mode): ${fmt(m.precision)}`,
      `- Decoys flagged as blocking: ${fmt(m.decoyFalseBlocking)}`,
      `- Successor top-1: ${fmt(m.top1)} · top-3: ${fmt(m.top3)}`,
      `- "Needs walkthrough" precision: ${fmt(m.walkPrecision)} · recall: ${fmt(m.walkRecall)}`,
      `- Load balance (max items per successor ÷ mean, per case, averaged): ${load}`, ''].join('\n');
  });
  return lines.join('\n');
}

function surfaceTable(r: SplitResult): string {
  const order = ['J1', 'J2', 'J3', 'J4', 'J5', 'J7', 'J8', 'J9', 'J10', 'J11', 'J12', 'J13', 'J14', 'J15', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'X1', 'X2'];
  return ['| Surface | Recall (REST + GRAPH) |', '|---|---|', ...order.filter((s) => r.perSurface[s]).map((s) => `| ${s} | ${fmt(r.perSurface[s]!, false)} |`)].join('\n');
}

function splitSection(r: SplitResult): string {
  return [`## ${r.split === 'holdout' ? 'Holdout (frozen, never tuned on)' : 'Dev'}`, '',
    `${r.orgs} orgs, ${r.cases} leavers, ${r.items} planted items. Engine time per leaver (p50): ${r.engineMsP50.toFixed(1)} ms.`, '',
    '### Strategies', '', strategyTable(r), '',
    'Baselines are scored on objects found (they do not classify break modes). B2 picks the manager as successor for every item it covers.', '',
    '### Loose Ends detail', '', leTable(r),
    '### Per surface', '', surfaceTable(r), '',
    '### Verdict safety', '',
    `- READY never returned while something blocking is unresolved or unchecked: ${fmt(r.verdict.safe)} (READY returned in ${r.verdict.readyCount} scenarios)`,
    `- READY returned when truth says it is safe: ${fmt(r.verdict.conservative)}`, '',
    r.misses.length ? `### First misses\n\n${r.misses.map((m) => `- ${m}`).join('\n')}\n` : '',
    r.falsePositives.length ? `### First false positives\n\n${r.falsePositives.map((m) => `- ${m}`).join('\n')}\n` : '',
  ].join('\n');
}

export function gate(r: SplitResult, thresholds: Record<string, number>): string[] {
  const m = r.strategies['Loose Ends REST + GRAPH'];
  const checks: Array<[string, number | undefined, number, 'min' | 'max']> = [
    ['blockingRecall', value(m.blockingPairs), thresholds.blockingRecall!, 'min'],
    ['decoyFalseBlocking', value(m.decoyFalseBlocking), thresholds.decoyFalseBlocking!, 'max'],
    ['successorTop3', value(m.top3), thresholds.successorTop3!, 'min'],
    ['verdictSafety', value(r.verdict.safe), thresholds.verdictSafety!, 'min'],
  ];
  return checks.filter(([, v, t, dir]) => v === undefined || (dir === 'min' ? v < t : v > t)).map(([n, v, t, dir]) => `${n} = ${v ?? 'n/a'} (${dir} ${t})`);
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const arg = (k: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : undefined; };
  const which = arg('--split') ?? 'dev';
  const splits: Array<'dev' | 'holdout'> = which === 'all' ? ['dev', 'holdout'] : [which as 'dev' | 'holdout'];
  const results = splits.map(runSplit);
  const date = new Date().toISOString().slice(0, 10);
  mkdirSync(join(import.meta.dirname, 'results'), { recursive: true });
  for (const r of results) {
    writeFileSync(join(import.meta.dirname, 'results', `${date}-${r.split}.json`), JSON.stringify(r, null, 2));
    console.log(splitSection(r));
  }
  if (process.argv.includes('--report')) {
    const template = readFileSync(join(import.meta.dirname, 'BENCHMARK.head.md'), 'utf8');
    const body = results.map(splitSection).join('\n');
    writeFileSync(join(import.meta.dirname, '..', 'docs', 'BENCHMARK.md'), `${template.replace('{{DATE}}', date)}\n${body}`);
    // Compact copy bundled into the console's Benchmark tab (counts only, no org data).
    const KEEP = ['blockingObjects', 'allObjects', 'decoyFalseBlocking', 'top1', 'top3'] as const;
    const latest = {
      date,
      splits: results.map((r) => ({
        split: r.split, orgs: r.orgs, cases: r.cases, items: r.items, engineMsP50: r.engineMsP50, verdict: r.verdict, perSurface: r.perSurface,
        strategies: Object.fromEntries(Object.entries(r.strategies).map(([name, m]) => [name, Object.fromEntries(KEEP.map((k) => [k, m[k]]))])),
      })),
    };
    writeFileSync(join(import.meta.dirname, 'results', 'latest.json'), `${JSON.stringify(latest, null, 1)}\n`);
    console.log('wrote docs/BENCHMARK.md and bench/results/latest.json');
  }
  if (process.argv.includes('--gate')) {
    const thresholds = JSON.parse(readFileSync(join(import.meta.dirname, 'thresholds.json'), 'utf8')) as Record<string, number>;
    const failed = results.flatMap((r) => gate(r, thresholds));
    if (failed.length > 0) { console.error(`Release gate failed:\n${failed.join('\n')}`); process.exit(1); }
    console.log('release gate passed');
  }
}
