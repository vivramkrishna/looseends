// Recording browser: the human's installed Chrome, started plainly (no automation flags, so Google/Atlassian sign-in
// works) with a debugging port, on a profile outside the repo. The human signs in once in that window and leaves it
// open; the recorder attaches over CDP. Each recording tab is emulated at 1536x864, scaled 2.5x (3840x2160 frames).
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const SITE = 'https://northwind-ops.atlassian.net';
export const PROFILE = join(homedir(), '.looseends-video', 'profile');
export const VIEWPORT = { width: 1536, height: 864 };
export const DPR = 2.5;
const PORT = 9334;

async function connect(): Promise<Browser | undefined> {
  try {
    return await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`, { timeout: 3000 });
  } catch {
    return undefined;
  }
}

/** Start the plain Chrome window if it is not running (used for sign-in and for recording). */
export async function ensureChrome(url = `${SITE}/jira`): Promise<Browser> {
  let b = await connect();
  if (b) return b;
  const p = spawn('google-chrome', [`--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, '--no-first-run',
    '--no-default-browser-check', '--window-size=1700,1050', '--hide-scrollbars', url], { detached: true, stdio: 'ignore' });
  p.unref();
  for (let i = 0; i < 40 && !b; i++) {
    await new Promise((r) => setTimeout(r, 500));
    b = await connect();
  }
  if (!b) throw new Error('Chrome did not open its debugging port');
  return b;
}

export async function launch(): Promise<BrowserContext> {
  const b = await ensureChrome();
  return b.contexts()[0]!;
}

/** Emulate the recording viewport and scale on a tab. */
export async function emulate(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: DPR, mobile: false });
}
