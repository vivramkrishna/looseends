// Recording kit: CDP screencast capture at DPR 2 (3840x2160 frames), an injected cursor with click ripple, and an
// event log (clicks with their boxes, named markers) that the Remotion edit uses for zooms and scene cuts.
import type { BrowserContext, CDPSession, Locator, Page } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { VIEWPORT } from './browser';

export const RAW = resolve(import.meta.dirname, '../raw');
export const CLIPS = resolve(import.meta.dirname, '../public/clips');

type Box = { x: number; y: number; width: number; height: number };
export type ClipEvent =
  | { t: number; kind: 'click' | 'focus'; box: Box; label?: string }
  | { t: number; kind: 'marker'; name: string; box?: Box };

const CURSOR_JS = `(() => {
  if (window.__psCursorInit) return; window.__psCursorInit = true;
  const make = () => {
    if (document.getElementById('ps-cursor') || !document.body) return;
    const c = document.createElement('div');
    c.id = 'ps-cursor';
    c.style.cssText = 'position:fixed;left:0;top:0;width:28px;height:28px;z-index:2147483647;pointer-events:none;transform:translate(-200px,-200px);transition:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))';
    c.innerHTML = '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M4 2 L4 22 L9.5 17 L13 25.5 L16.5 24 L13 15.8 L20.5 15.8 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);
    const st = document.createElement('style');
    st.textContent = '@keyframes psr{from{transform:translate(-50%,-50%) scale(.3);opacity:.55}to{transform:translate(-50%,-50%) scale(1.6);opacity:0}} .ps-ripple{position:fixed;width:44px;height:44px;border-radius:50%;background:rgba(12,102,228,.45);z-index:2147483646;pointer-events:none;animation:psr .55s ease-out forwards} *{scrollbar-width:none!important} ::-webkit-scrollbar{display:none!important}';
    document.head.appendChild(st);
  };
  window.__psCursor = (x, y) => { make(); const c = document.getElementById('ps-cursor'); if (c) c.style.transform = 'translate(' + (x - 4) + 'px,' + (y - 2) + 'px)'; };
  window.__psRipple = (x, y) => { make(); const r = document.createElement('div'); r.className = 'ps-ripple'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 700); };
  document.addEventListener('DOMContentLoaded', make);
})();`;

// Blurs any on-screen text that looks like an email address (admin pages show them), so none reaches a frame.
export const BLUR_EMAILS_JS = `(() => {
  const re = /[\\w.+-]+@[\\w-]+\\.[\\w.]+/;
  const scan = () => {
    const root = document.body || document.documentElement;
    if (!root) return 0;
    let hit = 0;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement;
      if (!el || el.tagName === 'STYLE' || el.tagName === 'SCRIPT') continue;
      if (re.test(n.nodeValue || '')) { hit++; if (el.style.filter !== 'blur(7px)') el.style.setProperty('filter', 'blur(7px)', 'important'); }
    }
    return hit;
  };
  window.__psBlurScan = scan;
  // Timers, not requestAnimationFrame: rAF pauses in background tabs. The interval also catches re-renders.
  let queued = false;
  const queue = () => { if (!queued) { queued = true; setTimeout(() => { queued = false; scan(); }, 0); } };
  new MutationObserver(queue).observe(document, { subtree: true, childList: true, characterData: true });
  setInterval(scan, 200);
})();`;

export async function prepare(ctx: BrowserContext): Promise<void> {
  await ctx.addInitScript(CURSOR_JS);
  await ctx.addInitScript(BLUR_EMAILS_JS);
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Rec {
  private cdp?: CDPSession;
  private frames: { file: string; ts: number }[] = [];
  private t0 = 0;
  private stopAt = 0;
  readonly events: ClipEvent[] = [];
  private cx = 768;
  private cy = 480;
  private dir: string;

  constructor(readonly page: Page, readonly name: string) {
    this.dir = join(RAW, 'frames', name);
  }

  /** Seconds since the first captured frame. */
  now(): number {
    return this.t0 ? Date.now() / 1000 - this.t0 : 0;
  }

  async start(): Promise<void> {
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
    await this.page.evaluate(CURSOR_JS).catch(() => undefined);
    await this.cursorTo(this.cx, this.cy);
    this.cdp = await this.page.context().newCDPSession(this.page);
    let n = 0;
    this.cdp.on('Page.screencastFrame', async (f) => {
      const ts = f.metadata.timestamp ?? Date.now() / 1000;
      if (!this.t0) this.t0 = ts;
      const file = join(this.dir, `${String(n++).padStart(6, '0')}.jpg`);
      writeFileSync(file, Buffer.from(f.data, 'base64'));
      this.frames.push({ file, ts });
      await this.cdp?.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => undefined);
    });
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 3840, maxHeight: 2160, everyNthFrame: 1 });
    for (let i = 0; i < 50 && !this.t0; i++) await this.page.waitForTimeout(100);
    if (!this.t0) this.t0 = Date.now() / 1000;
  }

  mark(name: string, box?: Box): void {
    this.events.push({ t: this.now(), kind: 'marker', name, ...(box ? { box } : {}) });
  }

  private async cursorTo(x: number, y: number): Promise<void> {
    await this.page.evaluate(([a, b]) => (window as unknown as { __psCursor?: (x: number, y: number) => void }).__psCursor?.(a, b), [x, y]).catch(() => undefined);
  }

  async move(x: number, y: number, ms = 750): Promise<void> {
    const sx = this.cx, sy = this.cy;
    const steps = Math.max(8, Math.round(ms / 22));
    for (let i = 1; i <= steps; i++) {
      const k = ease(i / steps);
      const px = sx + (x - sx) * k, py = sy + (y - sy) * k;
      await this.page.mouse.move(px, py);
      await this.cursorTo(px, py);
      await this.page.waitForTimeout(ms / steps / 2);
    }
    this.cx = x;
    this.cy = y;
  }

  async box(l: Locator): Promise<Box> {
    await l.first().scrollIntoViewIfNeeded({ timeout: 15000 }).catch(() => undefined);
    const b = await l.first().boundingBox({ timeout: 15000 });
    if (!b) throw new Error(`${this.name}: no box for ${l}`);
    return b;
  }

  /** Move to an element and click it, logging its box for a zoom. */
  async click(l: Locator, label?: string, opts: { hold?: number; ms?: number } = {}): Promise<Box> {
    const b = await this.box(l);
    await this.move(b.x + b.width / 2, b.y + b.height / 2, opts.ms);
    await this.page.waitForTimeout(180);
    this.events.push({ t: this.now(), kind: 'click', box: b, ...(label ? { label } : {}) });
    await this.page.evaluate(([a, c]) => (window as unknown as { __psRipple?: (x: number, y: number) => void }).__psRipple?.(a, c), [b.x + b.width / 2, b.y + b.height / 2]);
    await l.first().click({ timeout: 15000 });
    await this.page.waitForTimeout(opts.hold ?? 600);
    return b;
  }

  /** Log an element as a zoom target without clicking it (optionally hover it). */
  async focus(l: Locator, label?: string, hover = false): Promise<Box> {
    const b = await this.box(l);
    if (hover) await this.move(b.x + Math.min(b.width / 2, 120), b.y + b.height / 2);
    this.events.push({ t: this.now(), kind: 'focus', box: b, ...(label ? { label } : {}) });
    return b;
  }

  async type(l: Locator, text: string, delay = 42): Promise<void> {
    await this.click(l, 'input', { hold: 250 });
    await l.first().pressSequentially(text, { delay });
  }

  async hold(ms: number): Promise<void> {
    await this.page.waitForTimeout(ms);
  }

  /** Park the cursor somewhere neutral. */
  async park(x = 1490, y = 820): Promise<void> {
    await this.move(x, y, 500);
  }

  async stop(): Promise<{ file: string; duration: number }> {
    await this.page.waitForTimeout(400);
    this.stopAt = Date.now() / 1000;
    await this.cdp?.send('Page.stopScreencast').catch(() => undefined);
    await this.page.waitForTimeout(300);
    if (!this.frames.length) throw new Error(`${this.name}: no frames captured`);
    const list = join(this.dir, 'list.ffconcat');
    const lines = ['ffconcat version 1.0'];
    // Events are timed from t0; if the first frame came late (a slow page load), hold it back to t0 so the video and
    // the event times line up and the clip is as long as its log says.
    const lead = this.frames[0]!.ts - this.t0;
    if (lead > 0.05) lines.push(`file '${this.frames[0]!.file}'`, `duration ${lead.toFixed(4)}`);
    this.frames.forEach((f, i) => {
      const next = this.frames[i + 1]?.ts ?? this.stopAt;
      lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, next - f.ts).toFixed(4)}`);
    });
    lines.push(`file '${this.frames[this.frames.length - 1]!.file}'`);
    writeFileSync(list, lines.join('\n'));
    mkdirSync(CLIPS, { recursive: true });
    const out = join(CLIPS, `${this.name}.mp4`);
    const duration0 = this.stopAt - this.t0;
    writeFileSync(join(CLIPS, `${this.name}.json`), JSON.stringify({ name: this.name, duration: duration0, viewport: VIEWPORT, events: this.events }, null, 1));
    // LE_DEFER_ENCODE=1 keeps the frames and the concat list; `npx tsx record/encode.ts <scene>` encodes later
    // (used while another job needs the machine's memory).
    if (process.env.LE_DEFER_ENCODE) return { file: list, duration: duration0 };
    encodeClip(list, out);
    rmSync(this.dir, { recursive: true, force: true });
    return { file: out, duration: duration0 };
  }
}

/** Encode a scene's captured frames (its concat list) into the 4K clip. */
export function encodeClip(list: string, out: string): void {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list,
      '-vf', 'scale=3840:2160:flags=lanczos,fps=30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
}
