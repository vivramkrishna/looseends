// Orphan sweep (plan §4.1 item 7, §16.1): objects still owned or led by a deactivated account, site-wide.
// Resumable: each call runs until its time budget, state lives in kv. The weekly trigger runs it asApp in
// one long invocation; "Run now" in the console runs it asUser in steps. Pages are not swept (no owner
// search in Confluence): a rescue case per person scans them.
import type { SurfaceId } from '../shared/types';
import { type Http, HttpError, type Principal, p } from './http';
import type { Repo } from './store/repo';

export interface SweepObject { surface: SurfaceId; id: string; title: string; url: string }
export interface SweepOwner { accountId: string; name: string; objects: SweepObject[] }
export interface SweepState {
  startedAt: string;
  finishedAt?: string;
  by: string; // 'schedule' or the admin's account id
  phase: 'J1' | 'J3' | 'J7' | 'J8' | 'done';
  startAt: number;
  owners: Record<string, SweepOwner>;
  scanned: Partial<Record<SurfaceId, number>>;
  notes: string[];
}

export const SWEEP_STATE = 'sweep:state';
export const SWEEP_LAST = 'sweep:last';
export const SWEEP_CAPS = { filters: 2000, dashboards: 1000, projects: 300, objects: 2000 } as const;

interface ApiUser { accountId?: string; displayName?: string; active?: boolean }
interface Paged<T> { values?: T[]; isLast?: boolean }

export async function startSweep(repo: Repo, by: string, nowIso: string): Promise<SweepState> {
  const st: SweepState = { startedAt: nowIso, by, phase: 'J1', startAt: 0, owners: {}, scanned: {}, notes: [] };
  await repo.setKv(SWEEP_STATE, st);
  return st;
}

function add(st: SweepState, owner: ApiUser | undefined, obj: SweepObject) {
  if (!owner?.accountId || owner.active !== false) return;
  const total = Object.values(st.owners).reduce((n, o) => n + o.objects.length, 0);
  if (total >= SWEEP_CAPS.objects) { if (!st.notes.includes('capped')) st.notes.push('capped'); return; }
  const o = (st.owners[owner.accountId] ??= { accountId: owner.accountId, name: owner.displayName ?? 'Former user', objects: [] });
  o.objects.push(obj);
}

/** Run the sweep until done or out of budget. */
export async function sweepStep(
  http: Http, repo: Repo, siteUrl: string, principal: Principal,
  opts: { budgetMs?: number; now?: () => number } = {},
): Promise<SweepState | undefined> {
  const now = opts.now ?? Date.now;
  const start = now();
  const st = await repo.getKv<SweepState>(SWEEP_STATE);
  if (!st || st.phase === 'done') return st;
  const site = siteUrl.replace(/\/$/, '');
  const get = <T>(path: string) => http.json<T>('jira', 'GET', path, undefined, principal);
  const bump = (s: SurfaceId, n: number) => { st.scanned[s] = (st.scanned[s] ?? 0) + n; };
  const nextPhase = (ph: SweepState['phase']) => { st.phase = ph; st.startAt = 0; };

  // At least one page per call, so a slow call can never stall the sweep.
  for (let first = true; st.phase !== 'done' && (first || now() - start < (opts.budgetMs ?? 12_000)); first = false) {
    if (st.phase === 'J1') {
      const page = await get<Paged<{ id: string; name: string; owner?: ApiUser; viewUrl?: string }>>(
        p`/rest/api/3/filter/search?overrideSharePermissions=true&expand=owner&maxResults=100&startAt=${st.startAt}`);
      for (const f of page.values ?? []) add(st, f.owner, { surface: 'J1', id: String(f.id), title: f.name, url: f.viewUrl ?? `${site}/issues/?filter=${f.id}` });
      bump('J1', page.values?.length ?? 0);
      st.startAt += page.values?.length ?? 0;
      if (page.isLast !== false || !page.values?.length || st.startAt >= SWEEP_CAPS.filters) nextPhase('J3');
    } else if (st.phase === 'J3') {
      const page = await get<Paged<{ id: string; name: string; owner?: ApiUser; view?: string }>>(
        p`/rest/api/3/dashboard/search?expand=owner&maxResults=100&startAt=${st.startAt}`);
      for (const d of page.values ?? []) add(st, d.owner, { surface: 'J3', id: String(d.id), title: d.name, url: d.view?.startsWith('http') ? d.view : `${site}/jira/dashboards/${d.id}` });
      bump('J3', page.values?.length ?? 0);
      st.startAt += page.values?.length ?? 0;
      if (page.isLast !== false || !page.values?.length || st.startAt >= SWEEP_CAPS.dashboards) nextPhase('J7');
    } else if (st.phase === 'J7') {
      const page = await get<Paged<{ key: string; name: string; lead?: ApiUser }>>(p`/rest/api/3/project/search?expand=lead&maxResults=50&startAt=${st.startAt}`);
      for (const pr of page.values ?? []) add(st, pr.lead, { surface: 'J7', id: pr.key, title: pr.name, url: `${site}/browse/${pr.key}` });
      bump('J7', page.values?.length ?? 0);
      st.startAt += page.values?.length ?? 0;
      if (page.isLast !== false || !page.values?.length || st.startAt >= SWEEP_CAPS.projects) nextPhase('J8');
    } else if (st.phase === 'J8') {
      const page = await get<Paged<{ key: string }>>(p`/rest/api/3/project/search?maxResults=10&startAt=${st.startAt}`);
      for (const pr of page.values ?? []) {
        let comps: Array<{ id: string; name: string; lead?: ApiUser }> = [];
        try { comps = await get(p`/rest/api/3/project/${pr.key}/components`); } catch (e) {
          if (!(e instanceof HttpError && (e.denied || e.missing))) throw e;
        }
        for (const cp of comps) add(st, cp.lead, { surface: 'J8', id: String(cp.id), title: `${cp.name} (${pr.key})`, url: `${site}/issues/?jql=${encodeURIComponent(`component = ${cp.id}`)}` });
        bump('J8', comps.length);
      }
      st.startAt += page.values?.length ?? 0;
      if (page.isLast !== false || !page.values?.length || st.startAt >= SWEEP_CAPS.projects) {
        st.phase = 'done';
        st.finishedAt = new Date(now()).toISOString();
      }
    }
    await repo.setKv(SWEEP_STATE, st);
  }
  if (st.phase === 'done') await repo.setKv(SWEEP_LAST, st);
  return st;
}
