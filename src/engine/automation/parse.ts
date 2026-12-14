// Automation export analyser. Reads the JSON an admin exports from
// Jira settings → System → Automation rules → Export. Never executes or renders rule content.
// Key names match a real rule from Jira's rule API (fixture test/fixtures/api/automation-rule-real.json, checked
// 21 Nov 2026). Unknown keys fall through to "references", so a new export shape degrades to a weaker finding.
import type { AutomationHit, AutomationHitKind, AutomationRuleHit, AutomationScan } from '../../shared/types';
import { cmpStr } from '../util';

export const MAX_EXPORT_BYTES = 50 * 1024 * 1024;
export const MAX_DEPTH = 200;

const ACTOR_KEYS = new Set(['actor', 'actoraccountid']);
const OWNER_KEYS = new Set(['authoraccountid', 'owner', 'owneraccountid', 'createdby']);
const CONDITION_KEYS = new Set(['jql', 'condition', 'conditions', 'query', 'expression', 'smartvalue']);
const NOTIFY_TYPE = /notif|email|mail|slack|teams|sms|message/i;

export interface ParseOptions {
  source?: 'EXPORT' | 'DEMO';
  uploadedAt: string;
  maxBytes?: number;
}

interface Frame { value: unknown; path: Array<string | number>; types: string[]; depth: number }

function pathString(path: Array<string | number>): string {
  return path.map((p, i) => (typeof p === 'number' ? `[${p}]` : i === 0 ? p : `.${p}`)).join('');
}

export function classifyHit(path: Array<string | number>, types: string[], value: string, accountId: string): AutomationHitKind {
  const keys = path.filter((p): p is string => typeof p === 'string').map((k) => k.toLowerCase());
  if (keys.some((k) => ACTOR_KEYS.has(k))) return 'actor';
  if (keys.some((k) => OWNER_KEYS.has(k))) return 'owner';
  // Nearest enclosing component type that says what it does (inner {type: 'ACCOUNT_ID'} values say nothing).
  const meaningful = [...types].reverse().find((t) => /assign|condition/i.test(t) || NOTIFY_TYPE.test(t)) ?? '';
  if (/assign/i.test(meaningful)) return 'assigns';
  if (NOTIFY_TYPE.test(meaningful)) return 'notifies';
  const last = keys[keys.length - 1] ?? '';
  if (CONDITION_KEYS.has(last) || /condition/i.test(meaningful) || (value !== accountId && /\b(=|!=|~|in|was)\b|\{\{/i.test(value))) return 'condition';
  return 'references';
}

function ruleState(rule: Record<string, unknown>): AutomationRuleHit['state'] {
  const s = rule.state ?? rule.status;
  if (typeof s === 'string') {
    if (/^enabled$/i.test(s)) return 'ENABLED';
    if (/^disabled$/i.test(s)) return 'DISABLED';
  }
  if (typeof rule.enabled === 'boolean') return rule.enabled ? 'ENABLED' : 'DISABLED';
  return 'UNKNOWN';
}

function ruleScope(rule: Record<string, unknown>): string {
  const scope = rule.ruleScope as { resources?: unknown } | undefined;
  const resources = Array.isArray(scope?.resources) ? scope!.resources.filter((r): r is string => typeof r === 'string') : undefined;
  const projects = Array.isArray(rule.projects) ? rule.projects : undefined;
  if (resources) {
    if (resources.length === 0 || resources.some((r) => !/project\//.test(r))) return 'global';
    if (resources.length > 1) return 'multi-project';
    return resources[0]!.split('project/')[1] ?? 'project';
  }
  if (projects) {
    if (projects.length === 0) return 'global';
    if (projects.length > 1) return 'multi-project';
    const p = projects[0] as Record<string, unknown> | undefined;
    return String(p?.projectKey ?? p?.projectId ?? 'project');
  }
  return 'unknown';
}

/** Walk one rule iteratively and record every string that contains the account ID. */
function scanRule(rule: unknown, accountId: string, warnings: string[]): AutomationHit[] {
  const hits = new Map<string, AutomationHit>();
  const stack: Frame[] = [{ value: rule, path: [], types: [], depth: 0 }];
  let depthWarned = false;
  while (stack.length > 0) {
    const f = stack.pop()!;
    if (f.depth > MAX_DEPTH) {
      if (!depthWarned) { warnings.push(`A rule is nested deeper than ${MAX_DEPTH} levels; the deepest part was not read.`); depthWarned = true; }
      continue;
    }
    const v = f.value;
    if (typeof v === 'string') {
      if (accountId && v.includes(accountId)) {
        const p = pathString(f.path);
        if (!hits.has(p)) hits.set(p, { path: p, kind: classifyHit(f.path, f.types, v, accountId) });
      }
    } else if (Array.isArray(v)) {
      for (let i = v.length - 1; i >= 0; i--) stack.push({ value: v[i], path: [...f.path, i], types: f.types, depth: f.depth + 1 });
    } else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      const types = typeof o.type === 'string' ? [...f.types, o.type] : f.types;
      for (const k of Object.keys(o).sort(cmpStr).reverse()) stack.push({ value: o[k], path: [...f.path, k], types, depth: f.depth + 1 });
    }
  }
  return [...hits.values()].sort((a, b) => cmpStr(a.path, b.path));
}

export function parseAutomationExport(input: string | unknown, accountId: string, opts: ParseOptions): AutomationScan {
  const warnings: string[] = [];
  const base: AutomationScan = { source: opts.source ?? 'EXPORT', uploadedAt: opts.uploadedAt, ruleCount: 0, rules: [], warnings };
  let root: unknown = input;
  if (typeof input === 'string') {
    const max = opts.maxBytes ?? MAX_EXPORT_BYTES;
    if (input.length > max) {
      warnings.push(`The file is larger than ${Math.round(max / 1024 / 1024)} MB. Export rules per project and upload each file.`);
      return base;
    }
    try { root = JSON.parse(input); } catch {
      warnings.push('The file is not valid JSON. Upload the file exactly as Jira exported it.');
      return base;
    }
  }
  const rules = Array.isArray(root) ? root
    : root && typeof root === 'object' && Array.isArray((root as Record<string, unknown>).rules) ? (root as { rules: unknown[] }).rules
      : undefined;
  if (!rules) {
    warnings.push('No rules found: expected {"rules": [...]} or a list of rules.');
    return base;
  }
  base.ruleCount = rules.length;
  rules.forEach((rule, i) => {
    if (!rule || typeof rule !== 'object') return;
    const r = rule as Record<string, unknown>;
    const hits = scanRule(r, accountId, warnings);
    if (hits.length === 0) return;
    const id = String(r.id ?? r.ruleId ?? r.uuid ?? `index-${i}`);
    base.rules.push({ ruleId: id, name: typeof r.name === 'string' ? r.name : `Rule ${id}`, state: ruleState(r), scope: ruleScope(r), hits });
  });
  base.rules.sort((a, b) => cmpStr(a.ruleId, b.ruleId));
  return base;
}

/** Re-upload check (§13.2 step 5): which hits disappeared since the first upload. */
export function compareScans(before: AutomationScan, after: AutomationScan): {
  resolved: Array<{ ruleId: string; kind: AutomationHitKind }>;
  remaining: Array<{ ruleId: string; kind: AutomationHitKind }>;
} {
  const kinds = (s: AutomationScan) => new Set(s.rules.flatMap((r) => r.hits.map((h) => `${r.ruleId}|${h.kind}`)));
  const a = kinds(before);
  const b = kinds(after);
  const split = (k: string) => { const [ruleId, kind] = k.split('|'); return { ruleId: ruleId!, kind: kind as AutomationHitKind }; };
  return {
    resolved: [...a].filter((k) => !b.has(k)).sort(cmpStr).map(split),
    remaining: [...a].filter((k) => b.has(k)).sort(cmpStr).map(split),
  };
}
