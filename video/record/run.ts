// Record scenes: npx tsx record/run.ts <scene|prefix*> [...]   e.g. `v5-townhall-rovo` or `v5-*`
// Each scene gets a fresh tab; the clip goes to public/clips/<scene>.mp4 with its event log beside it,
// and any AI answer text to raw/answers/<scene>.txt.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { emulate, launch } from './browser';
import { prepare, RAW, Rec } from './kit';
import { openPage } from './scenes/common';
import { app, features, fixIt } from './scenes/app';
import { v5 } from './scenes/v5';

const LIMIT_S = Number(process.env.LE_SCENE_LIMIT_S ?? 300);
const ALL = { ...app, ...fixIt, ...features, ...v5 };
const want = process.argv.slice(2);
if (!want.length) {
  console.log(Object.keys(ALL).join('\n'));
  process.exit(0);
}
const names = Object.keys(ALL).filter((n) => want.some((w) => (w.endsWith('*') ? n.startsWith(w.slice(0, -1)) : n === w)));
const ctx = await launch();
await prepare(ctx);
mkdirSync(join(RAW, 'answers'), { recursive: true });
let failed = 0;
for (const name of names) {
  const scene = ALL[name]!;
  const page = await ctx.newPage();
  await emulate(page);
  await page.bringToFront();
  try {
    const rec = new Rec(page, name);
    const work = (async () => {
      if (scene.url) await openPage(page, scene.url);
      await rec.start();
      const answer = await scene.run(rec);
      return { answer, ...(await rec.stop()) };
    })();
    const limit = new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`scene timed out after ${LIMIT_S} s`)), LIMIT_S * 1000));
    const { answer, duration } = await Promise.race([work, limit]);
    if (typeof answer === 'string' && answer) writeFileSync(join(RAW, 'answers', `${name}.txt`), answer);
    console.log(`OK ${name} ${duration.toFixed(1)}s${answer ? `\n   ${String(answer).replace(/\s+/g, ' ').slice(0, 400)}` : ''}`);
  } catch (e) {
    failed++;
    await page.screenshot({ path: join(RAW, `${name}-error.png`) }).catch(() => undefined);
    console.log(`FAIL ${name}: ${(e as Error).message.split('\n')[0]}`);
  } finally {
    await page.close().catch(() => undefined);
  }
}
await ctx.browser()?.close(); // disconnects; the Chrome window stays open
process.exit(failed ? 1 : 0);
