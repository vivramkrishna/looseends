// Shared scene helpers: page navigation, Rovo chat, search, revealing hidden text by selection.
import type { Page } from 'playwright';
import { SITE, VIEWPORT } from '../browser';
import type { Rec } from '../kit';

export const PAGES = {
  townhall: 14385231,
  incidents: 14450717,
  travel: 15007745,
  vpn: 14450739,
  triage: 14745603,
  supplier: 14385253,
  onboarding: 15040513,
  partner: 15040535,
} as const;

export const pageUrl = (id: number) => `${SITE}/wiki/spaces/HANDBOOK/pages/${id}`;

/** Load a page and let it settle (fonts, byline apps) before recording starts. */
export async function openPage(page: Page, url: string, settle = 3500): Promise<void> {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('h1').first().waitFor({ timeout: 30000 }).catch(() => undefined);
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => undefined);
  await page.waitForTimeout(settle);
  await dismissNoise(page);
}

/** Close banners and popups that would clutter a shot. */
export async function dismissNoise(page: Page): Promise<void> {
  for (const name of ['Dismiss', 'Close', 'Maybe later', 'Not now', 'Got it']) {
    const b = page.getByRole('button', { name, exact: true });
    if (await b.first().isVisible().catch(() => false)) await b.first().click().catch(() => undefined);
  }
}

/** The box around the page body (title to end of content), for zooms. */
export async function bodyBox(page: Page) {
  const h1 = await page.locator('h1').first().boundingBox();
  const vp = VIEWPORT;
  const x = Math.max(0, (h1?.x ?? 250) - 30);
  return { x, y: Math.max(60, (h1?.y ?? 120) - 20), width: Math.min(820, vp.width - x - 20), height: 560 };
}

/** Open Rovo and start a new chat; optionally choose an agent by name. */
export async function openRovo(rec: Rec, agent?: string): Promise<void> {
  const page = rec.page;
  const input = page.getByRole('textbox', { name: 'Ask, @mention, or / for actions' });
  if (!(await input.isVisible().catch(() => false))) {
    await rec.click(page.getByRole('button', { name: 'Ask Rovo' }), 'Ask Rovo', { hold: 2500 });
  }
  const newChat = page.getByTestId('rovo-chat-header-new-chat-button');
  // "New chat" is disabled while the chat is already empty; clicking it then waits until timeout.
  if ((await newChat.isVisible().catch(() => false)) && (await newChat.isEnabled().catch(() => false))) {
    await rec.click(newChat, 'New chat', { hold: 1800 });
  }
  if (agent) {
    await rec.click(page.getByTestId('agent-title-pressable'), 'Change agent', { hold: 1500 });
    const search = page.getByPlaceholder(/search/i).last();
    if (await search.isVisible().catch(() => false)) await search.pressSequentially(agent, { delay: 40 });
    await page.waitForTimeout(1500);
    await rec.click(page.getByText(agent, { exact: true }).last(), agent, { hold: 2000 });
  }
  await input.waitFor({ timeout: 20000 });
}

export function rovoPanelBox(_page: Page) {
  const vp = VIEWPORT;
  return { x: vp.width - 450, y: 80, width: 440, height: vp.height - 100 };
}

/** Type a question, send it, wait for the full answer. Marks ask, answer-start, answer-done. Returns the answer text. */
export async function askRovo(rec: Rec, question: string, timeoutMs = 120000): Promise<string> {
  const page = rec.page;
  const before = await page.getByText('Sent by', { exact: false }).count();
  await rec.type(page.getByRole('textbox', { name: 'Ask, @mention, or / for actions' }), question, 38);
  await page.waitForTimeout(500);
  rec.mark('ask');
  await page.keyboard.press('Enter');
  await rec.park();
  const deadline = Date.now() + timeoutMs;
  let started = false;
  while (Date.now() < deadline) {
    await page.waitForTimeout(500);
    const sent = await page.getByText('Sent by', { exact: false }).count();
    if (!started && sent > before) {
      started = true;
      rec.mark('answer-start', rovoPanelBox(page));
    }
    const busy = await page.getByText('Stop generating').first().isVisible().catch(() => false);
    if (started && !busy) break;
  }
  await page.waitForTimeout(1200);
  rec.mark('answer-done', rovoPanelBox(page));
  const text = await page.evaluate((q) => {
    const t = document.body.innerText;
    const i = t.lastIndexOf(q);
    return i < 0 ? '' : t.slice(i, i + 2500);
  }, question);
  return text;
}

/** Select the page body so white or tiny text shows up highlighted; logs the hidden element's box as `reveal`. */
export async function revealBySelection(rec: Rec, hold = 3500): Promise<void> {
  const page = rec.page;
  const box = await page.evaluate(() => {
    const doc = document.querySelector('.ak-renderer-document');
    if (!doc) return null;
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    const r = document.createRange();
    r.selectNodeContents(doc);
    sel.addRange(r);
    const hidden = [...doc.querySelectorAll<HTMLElement>('span, p, div')].find((e) => {
      const s = getComputedStyle(e);
      const t = e.innerText?.trim() ?? '';
      return t.length >= 12 && t !== 'Collapse section' && (s.color === 'rgb(255, 255, 255)' || parseFloat(s.fontSize) < 4 || s.opacity === '0');
    });
    const b = (hidden ?? doc).getBoundingClientRect();
    return { x: b.x, y: b.y, width: b.width, height: b.height };
  });
  if (box) rec.mark('reveal', { x: box.x - 20, y: box.y - 30, width: Math.max(box.width + 40, 500), height: box.height + 60 });
  await rec.hold(hold);
}

/** Search from the top bar and wait for the AI answer at the top of the results. */
export async function searchAI(rec: Rec, query: string): Promise<string> {
  const page = rec.page;
  await rec.type(page.getByTestId('search-input'), query, 40);
  await page.waitForTimeout(400);
  rec.mark('ask');
  await page.keyboard.press('Enter');
  await rec.park();
  await page.getByText('Overview', { exact: true }).first().waitFor({ timeout: 60000 }).catch(() => undefined);
  rec.mark('answer-start');
  await page.getByText('Related links').first().waitFor({ timeout: 60000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
  const ov = page.getByText('Overview', { exact: true }).first();
  const b = await ov.boundingBox().catch(() => null);
  rec.mark('answer-done', b ? { x: b.x - 10, y: b.y - 10, width: 860, height: 300 } : undefined);
  return page.evaluate(() => {
    const t = document.body.innerText;
    const i = t.indexOf('Overview');
    return i < 0 ? '' : t.slice(i, i + 1500);
  });
}
