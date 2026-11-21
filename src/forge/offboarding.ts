// Which tickets are offboarding tickets, who they name, and the jobs that act on them without an admin
// present: auto-start (plan §16.2) and retention (plan §14.3).
import type { Settings } from '../shared/types';
import { type Http, HttpError, p } from './http';
import type { caseService } from './service';

type Service = ReturnType<typeof caseService>;
const DAY_MS = 86_400_000;
export const DEFAULT_RETENTION_DAYS = 365;

/** Empty project or type lists match everything; types match by id or name (any case). */
export function isOffboardingTicket(s: Settings, projectKey?: string, issueType?: { id?: string; name?: string }): boolean {
  if (s.offboardingProjects?.length && !(projectKey && s.offboardingProjects.includes(projectKey))) return false;
  if (!s.offboardingIssueTypes?.length) return true;
  const want = s.offboardingIssueTypes.map((t) => t.toLowerCase());
  return [issueType?.id, issueType?.name].some((v) => !!v && want.includes(v.toLowerCase()));
}

/** A single- or multi-user picker value -> the first account id. */
export function leaverOf(value: unknown): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  const id = (first as { accountId?: unknown } | null | undefined)?.accountId;
  return typeof id === 'string' && id ? id : undefined;
}

interface TicketFields { project?: { key?: string }; issuetype?: { id?: string; name?: string }; [k: string]: unknown }

/** Read the ticket and return the leaver its user field names, if it is an offboarding ticket. */
export async function ticketLeaver(http: Http, s: Settings, issueKey: string): Promise<{ offboarding: boolean; leaverId?: string }> {
  const fields = ['project', 'issuetype', ...(s.leaverField ? [s.leaverField] : [])].join(',');
  const issue = await http.json<{ fields?: TicketFields }>('jira', 'GET', p`/rest/api/3/issue/${issueKey}?fields=${fields}`);
  const f = issue.fields ?? {};
  if (!isOffboardingTicket(s, f.project?.key, f.issuetype)) return { offboarding: false };
  const leaverId = s.leaverField ? leaverOf(f[s.leaverField]) : undefined;
  return leaverId ? { offboarding: true, leaverId } : { offboarding: true };
}

/**
 * Auto-start: a new offboarding ticket naming the leaver opens a case (confidential, not scanned: scans
 * run as the admin who opens it). Only for configured projects, so no case appears for ordinary tickets.
 */
export async function autoStart(svc: Service, http: Http, issueKey: string): Promise<'created' | 'skipped' | 'exists'> {
  const s = await svc.settings();
  if (!s.autoStart || !s.leaverField || !s.offboardingProjects?.length) return 'skipped';
  let t: Awaited<ReturnType<typeof ticketLeaver>>;
  try {
    t = await ticketLeaver(http, s, issueKey);
  } catch (e) {
    if (e instanceof HttpError && (e.missing || e.denied)) return 'skipped';
    throw e;
  }
  if (!t.offboarding || !t.leaverId) return 'skipped';
  if (await svc.caseForTicket(issueKey)) return 'exists';
  await svc.createCase({ leaverId: t.leaverId, ticketKey: issueKey });
  return 'created';
}

/** Retention: purge cases older than the setting (default 365 days; 0 keeps them). Returns how many. */
export async function purgeOldCases(svc: Service, nowMs: number): Promise<number> {
  const days = (await svc.settings()).retentionDays ?? DEFAULT_RETENTION_DAYS;
  if (days <= 0) return 0;
  const cutoff = nowMs - days * DAY_MS;
  let n = 0;
  for (const c of await svc.listCases()) {
    if (c.deletedAt || Date.parse(c.createdAt) >= cutoff) continue;
    await svc.deleteCase(c.id);
    n++;
  }
  return n;
}
