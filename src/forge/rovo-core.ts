import { PRODUCT_NAME } from '../shared/brand';
// Rovo actions (plan §17.1), read-only. The engine decides; the agent only explains what these return.
// A recent case (scan < 24 h) is reused; otherwise a quick scan runs in memory and is thrown away, so asking
// Rovo never creates cases or writes anything on the site.
import { headlineSentence } from '../engine/explain';
import { SURFACE_NAMES } from '../engine/util';
import type { Analysis, OrgSnapshot, Person, Row } from '../shared/types';
import { personOf } from './collectors/people';
import { type Http, HttpError, p } from './http';
import { caseService } from './service';
import { memoryRepo } from './store/memory';
import type { Repo } from './store/repo';
import type { GraphClient } from './twg/client';

export interface RovoDeps {
  http: Http;
  repo: Repo;
  actor: string;
  siteUrl: string;
  isAdmin: () => Promise<boolean>;
  graph?: GraphClient;
  now?: () => number;
  /** Time a quick scan may take inside one action call. */
  quickScanMs?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_ADMIN = { error: 'Only Jira admins can see departure impact.' };
const ACCOUNT_ID = /^[0-9a-f]{24}$|^\d+:[0-9a-f-]{36}$/i;

/** Account id, or a name to search. Several matches -> the list, so the agent can ask. */
export async function resolvePerson(http: Http, query: string): Promise<{ person?: Person; matches?: Array<{ name: string; accountId: string }>; error?: string }> {
  const q = query.trim();
  if (!q) return { error: 'Say who is leaving (a name or an account ID).' };
  if (ACCOUNT_ID.test(q)) {
    try { return { person: personOf(await http.json('jira', 'GET', p`/rest/api/3/user?accountId=${q}`)) }; } catch (e) {
      if (e instanceof HttpError && e.missing) return { error: `No account with ID ${q} on this site.` };
      throw e;
    }
  }
  const found = (await http.json<Array<{ accountId: string; displayName?: string; active?: boolean; accountType?: string }>>('jira', 'GET', p`/rest/api/3/user/search?query=${q}&maxResults=10`))
    .filter((u) => u.accountType === 'atlassian');
  const exact = found.filter((u) => (u.displayName ?? '').toLowerCase() === q.toLowerCase());
  const pick = exact.length === 1 ? exact : found;
  if (pick.length === 0) return { error: `Nobody called "${q}" on this site.` };
  if (pick.length > 1) return { matches: pick.map((u) => ({ name: u.displayName ?? 'Unknown user', accountId: u.accountId })) };
  return { person: personOf(pick[0]!) };
}

interface Snapshotted { snapshot: OrgSnapshot; analysis: Analysis; source: 'case' | 'quick scan'; partial: boolean; caseId?: string; unfinished?: string[] }

async function analysisFor(deps: RovoDeps, person: Person): Promise<Snapshotted | { error: string }> {
  const now = deps.now ?? Date.now;
  const svc = caseService({ repo: deps.repo, http: deps.http, actor: deps.actor, siteUrl: deps.siteUrl, adapters: {}, ...(deps.graph ? { graph: deps.graph } : {}) });
  const recent = (await deps.repo.listCases()).filter((c) => c.leaverId === person.accountId && c.mode !== 'role-change') // a role change sees only part of the site.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const c of recent) {
    const v = await svc.view(c.id);
    if (v.snapshot && v.analysis && now() - Date.parse(v.snapshot.takenAt) < DAY_MS && v.progress.every((j) => j.state === 'done' || j.state === 'failed')) {
      const snapshot: OrgSnapshot = { ...v.snapshot, objects: [], activity: {} };
      return { snapshot, analysis: v.analysis, source: 'case', partial: false, caseId: c.id };
    }
  }
  // Quick scan in memory: nothing is stored on the site, nothing is written.
  const mem = memoryRepo();
  const quick = caseService({ repo: mem, http: deps.http, actor: deps.actor, siteUrl: deps.siteUrl, adapters: {}, ...(deps.graph ? { graph: deps.graph } : {}), budgetMs: deps.quickScanMs ?? 15_000 });
  const c = await quick.createCase({ leaverId: person.accountId });
  await quick.startScan(c.id);
  const r = await quick.scanStep(c.id);
  const v = await quick.view(c.id);
  if (!v.snapshot || !v.analysis) return { error: 'The quick scan could not read this person.' };
  // Checks the time limit cut off are "not checked", never silently missing.
  const unfinished = v.progress.filter((j) => j.state !== 'done' && j.state !== 'failed').map((j) => j.label);
  return { snapshot: { ...v.snapshot, objects: [], activity: {} }, analysis: v.analysis, source: 'quick scan', partial: !('done' in r && r.done), unfinished };
}

function suggestionOf(row: Row | undefined, snapshot: OrgSnapshot) {
  const s = row?.suggestions.find((x) => x.eligible) ?? row?.suggestions[0];
  if (!s) return undefined;
  return { name: snapshot.people[s.accountId]?.displayName ?? 'Unknown user', confidence: s.confidence, why: s.reasons.map((r) => r.text) };
}

export async function departureImpact(deps: RovoDeps, input: { person?: string }) {
  if (!(await deps.isAdmin())) return NOT_ADMIN;
  const who = await resolvePerson(deps.http, input.person ?? '');
  if (!who.person) return who.matches ? { ambiguous: true, matches: who.matches, message: 'Several people match. Which one?' } : { error: who.error };
  const a = await analysisFor(deps, who.person);
  if ('error' in a) return a;
  const { analysis, snapshot } = a;
  const rows = new Map(analysis.rows.map((r) => [r.key, r]));
  const seen = new Set<string>();
  const top = [...analysis.findings].sort((x, y) => y.severity - x.severity).filter((f) => {
    const k = `${f.ref.surface}:${f.ref.id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 15).map((f) => ({
    object: f.title, url: f.url, where: SURFACE_NAMES[f.surface], whatHappens: f.mode.toLowerCase(), severity: f.severity, tier: f.tier,
    suggestedSuccessor: suggestionOf(rows.get(`${f.ref.surface}:${f.ref.id}`) ?? analysis.rows.find((r) => r.findings.some((x) => x.refKey === `${f.ref.surface}:${f.ref.id}`)), snapshot) ?? null,
  }));
  return {
    person: who.person.displayName,
    active: who.person.active,
    source: a.source,
    partial: a.partial,
    headline: headlineSentence(analysis, who.person.displayName),
    total: analysis.headline.total,
    critical: analysis.headline.critical,
    top,
    notChecked: [
      // Skipped checks are listed too (e.g. Confluence when the app is in Jira only), so "nothing unchecked" is never implied.
      ...snapshot.coverage.filter((c) => c.status !== 'complete').map((c) => ({ what: SURFACE_NAMES[c.surface], status: c.notApplicable ? 'skipped' : c.status, reason: c.reason ?? '' })),
      ...(a.unfinished ?? []).map((what) => ({ what, status: 'not reached', reason: 'the quick scan stopped at its time limit' })),
    ],
    ...(a.partial ? { note: `Quick scan stopped at its time limit: open a case in ${PRODUCT_NAME} for the full picture.` } : {}),
    next: `Open the case in ${PRODUCT_NAME} to approve and move ownership. This tool is read-only: it changed nothing.`,
  };
}

export async function caseStatus(deps: RovoDeps, input: { person?: string; issueKey?: string }) {
  if (!(await deps.isAdmin())) return NOT_ADMIN;
  const svc = caseService({ repo: deps.repo, http: deps.http, actor: deps.actor, siteUrl: deps.siteUrl, adapters: {} });
  let found;
  if (input.issueKey?.trim()) found = await svc.caseForTicket(input.issueKey.trim().toUpperCase());
  else if (input.person?.trim()) {
    const who = await resolvePerson(deps.http, input.person);
    if (!who.person) return who.matches ? { ambiguous: true, matches: who.matches, message: 'Several people match. Which one?' } : { error: who.error };
    const c = (await deps.repo.listCases()).filter((x) => x.leaverId === who.person!.accountId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    found = c ? await svc.caseForTicket(c.ticketKey ?? '') ?? { case: c, verdict: (await svc.view(c.id)).analysis?.verdict } : undefined;
  } else return { error: 'Give a person or an offboarding ticket key.' };
  if (!found) return { error: 'No Loose Ends case for that person or ticket yet. Start one in Loose Ends.' };
  const f = found as { case: { leaverName: string; ticketKey?: string; step: string; lastDay?: string }; verdict?: { value: string; reasons: Array<{ text: string }> }; counts?: { toFix: number; done: number; manual: number } };
  return {
    person: f.case.leaverName,
    ticket: f.case.ticketKey ?? null,
    lastDay: f.case.lastDay ?? null,
    step: f.case.step,
    verdict: f.verdict?.value ?? 'not scanned',
    reasons: (f.verdict?.reasons ?? []).slice(0, 8).map((r) => r.text),
    ...(f.counts ? { counts: f.counts } : {}),
  };
}

export async function suggestSuccessor(deps: RovoDeps, input: { objectUrl?: string; person?: string }) {
  if (!(await deps.isAdmin())) return NOT_ADMIN;
  const url = (input.objectUrl ?? '').trim();
  if (!url) return { error: 'Give the URL of the filter, dashboard, page, project or component.' };
  const who = await resolvePerson(deps.http, input.person ?? '');
  if (!who.person) return who.matches ? { ambiguous: true, matches: who.matches, message: 'Several people match. Which one?' } : { error: who.error };
  const a = await analysisFor(deps, who.person);
  if ('error' in a) return a;
  const idInUrl = (r: Row) => url === r.url || url.includes(`/${r.ref.id}`) || url.includes(`=${r.ref.id}`) || url.endsWith(r.ref.id);
  const row = a.analysis.rows.find((r) => r.url === url) ?? a.analysis.rows.find(idInUrl);
  if (!row) return { error: `That object is not among what ${who.person.displayName} owns${a.partial ? ' (the quick scan was partial)' : ''}.` };
  return {
    object: row.title,
    person: who.person.displayName,
    suggestions: row.suggestions.slice(0, 3).map((s) => ({
      name: a.snapshot.people[s.accountId]?.displayName ?? 'Unknown user', confidence: s.confidence, points: s.points, eligible: s.eligible,
      why: s.reasons.map((r) => `${r.text} (${r.points ?? 0})`),
    })),
    ...(row.suggestions.length === 0 ? { note: 'Nobody else appears in the work around this object; pick someone in Loose Ends.' } : {}),
  };
}
