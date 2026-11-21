// Scheduled functions (plan §10). Run asApp: no user is present.
import { http, repo } from './platform';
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
