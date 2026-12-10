// Look at a page before scripting a scene: npx tsx record/probe.ts <name> <url> [click text...]
// Saves raw/probe/<name>.png and <name>.yml (accessibility tree). Clicks each text in order first, if given.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { emulate, launch } from './browser';
import { RAW } from './kit';

const [name, url, ...clicks] = process.argv.slice(2);
if (!name || !url) throw new Error('usage: probe.ts <name> <url> [click text...]');
const dir = join(RAW, 'probe');
mkdirSync(dir, { recursive: true });
const ctx = await launch();
const page = await ctx.newPage();
await emulate(page);
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(Number(process.env.PROBE_WAIT ?? 15000));
  for (const c of clicks) {
    const m = /^(tab|button|link):(.+)$/.exec(c);
    const l = m ? page.getByRole(m[1] as 'tab', { name: m[2], exact: true }) : page.getByText(c, { exact: true });
    await l.first().click({ timeout: 15000 });
    await page.waitForTimeout(4000);
  }
  await page.screenshot({ path: join(dir, `${name}.png`) });
  writeFileSync(join(dir, `${name}.yml`), await page.locator('body').ariaSnapshot());
  console.log(`probe ${name}: ${page.url()}`);
} finally {
  await page.close();
  await ctx.browser()?.close();
}
