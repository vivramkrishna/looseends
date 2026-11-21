// Scheduled and event functions (plan §10). Run asApp: no user is present.
import { http, httpApp, repo } from './platform';
import { autoStart, purgeOldCases } from './offboarding';
import { caseService } from './service';
import { SWEEP_STATE, type SweepState, startSweep, sweepStep } from './sweep';
import { resolveSettings } from '../engine';
import type { Settings } from '../shared/types';

/** Weekly orphan sweep: one long run (function timeout 900 s), resuming a sweep left unfinished. */
export async function orphanSweep(): Promise<void> {
  await repo.migrate();
  const settings = resolveSettings((await repo.getKv<Partial<Settings>>('settings')) ?? {});
  if (settings.sweepEnabled === false) return;
  const info = await http.json<{ baseUrl?: string }>('jira', 'GET', '/rest/api/3/serverInfo', undefined, 'app');
  const cur = await repo.getKv<SweepState>(SWEEP_STATE);
  if (!cur || cur.phase === 'done') await startSweep(repo, 'schedule', new Date().toISOString());
  const st = await sweepStep(http, repo, info.baseUrl ?? '', 'app', { budgetMs: 800_000 });
  console.log(`orphan sweep: ${st?.phase === 'done' ? 'done' : 'paused'}, ${Object.keys(st?.owners ?? {}).length} deactivated owner(s)`);
}

function appService() {
  return caseService({ repo, http: httpApp, actor: 'app', siteUrl: '', adapters: {}, log: (m) => console.warn(m) });
}

/** avi:jira:created:issue -> open a case for a configured offboarding ticket (settings.autoStart). */
export async function onIssueCreated(event: { issue?: { key?: string } }): Promise<void> {
  const key = event.issue?.key;
  if (!key) return;
  await repo.migrate();
  const r = await autoStart(appService(), httpApp, key);
  if (r !== 'skipped') console.log(`auto-start ${key}: ${r}`);
}

/** Daily: purge cases past the retention setting. */
export async function maintenance(): Promise<void> {
  await repo.migrate();
  const n = await purgeOldCases(appService(), Date.now());
  if (n > 0) console.log(`retention: purged ${n} case(s)`);
}
