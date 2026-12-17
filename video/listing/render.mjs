// Marketplace listing images for the Jira-only edition, rendered from HTML with Playwright.
//   cd video && node listing/render.mjs        → ../docs/marketplace/*.png
// Sizes follow what the listing form accepted for Plainsight (12 Dec 2026): logo 144×144, hero 960×600,
// banner 1120×548, screenshots 1840×900, highlight crops 580×330. Only Jira-only screenshots are used: the
// listed edition has no Confluence access.
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '../..');
const out = resolve(root, 'docs/marketplace');
mkdirSync(out, { recursive: true });
const png = (name) => `data:image/png;base64,${readFileSync(resolve(root, 'docs/evidence', `${name}.png`)).toString('base64')}`;
const icon = readFileSync(resolve(root, 'static/assets/icon.svg'), 'utf8').replace(/ width="24" height="24"/, ' width="100%" height="100%"');

const css = `
  * { margin: 0; box-sizing: border-box; }
  body { background: #0b0f17; color: #e8ecf4; font-family: "Inter", system-ui, "Segoe UI", Roboto, sans-serif; overflow: hidden; }
  .shot { border-radius: 10px; box-shadow: 0 18px 60px rgba(0,0,0,.55); border: 1px solid #232c3f; display: block; }
  .kicker { color: #ffb547; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
  h1 { font-weight: 800; letter-spacing: -.02em; line-height: 1.05; }
  .muted { color: #9aa6bd; }
  .mark { display: inline-block; vertical-align: middle; }
`;

/** Full screenshot on the brand background. */
const shotPage = (name) => `<div style="width:1840px;height:900px;display:flex;align-items:center;justify-content:center">
  <img class="shot" src="${png(name)}" style="height:840px"></div>`;

/** A crop of a screenshot at 580:330: [x, y, w] in the 1536×864 source, shown `boxW` wide. */
const cropBox = (name, [x, y, w], boxW = 580, extra = '') => {
  const scale = boxW / w;
  return `<div style="width:${boxW}px;height:${Math.round((boxW * 330) / 580)}px;overflow:hidden;position:relative;background:#fff;${extra}">
    <img src="${png(name)}" style="position:absolute;left:${-x * scale}px;top:${-y * scale}px;width:${1536 * scale}px"></div>`;
};
/** An exact region [x, y, w, h] of a screenshot, shown `boxW` wide. */
const regionBox = (name, [x, y, w, h], boxW, extra = '') => {
  const scale = boxW / w;
  return `<div style="width:${boxW}px;height:${Math.round(h * scale)}px;overflow:hidden;position:relative;background:#fff;${extra}">
    <img src="${png(name)}" style="position:absolute;left:${-x * scale}px;top:${-y * scale}px;width:${1536 * scale}px"></div>`;
};
const TOAST = ['gate-blocked', [47, 679, 402, 138]]; // the "Transition failed" message only
// Crops kept clear of Confluence wording (the listed edition is Jira only).
const SUCCESSORS = ['successors', [330, 300, 920]];
const TEAM = ['team-continuity', [370, 296, 700]];
const card = 'border-radius:10px;box-shadow:0 18px 60px rgba(0,0,0,.55);border:1px solid #232c3f;position:absolute;';

const pages = [
  { file: 'logo-144.png', w: 144, h: 144, html: `<div style="width:144px;height:144px;background:#fff;display:flex;align-items:center;justify-content:center">
      <div style="width:104px;height:104px">${icon}</div></div>` },
  { file: 'hero-960x600.png', w: 960, h: 600, html: `<div style="width:960px;height:600px;padding:48px;position:relative">
      <div class="kicker" style="font-size:14px"><span class="mark" style="width:22px;height:22px;margin-right:8px">${icon}</span>Loose Ends for Jira</div>
      <h1 style="font-size:44px;margin-top:16px;max-width:400px">See what breaks before someone leaves.</h1>
      <p class="muted" style="font-size:17px;line-height:1.5;margin-top:16px;max-width:380px">Filters, boards, dashboards, leads, roles and open work: find what depends on one person, move it with your approval, and keep the offboarding ticket open until nothing is left.</p>
      ${cropBox(...SUCCESSORS, 470, card + 'right:36px;top:48px')}
      ${regionBox(...TOAST, 400, card + 'right:110px;top:330px')}</div>` },
  { file: 'banner-1120x548.png', w: 1120, h: 548, html: `<div style="width:1120px;height:548px;padding:56px;position:relative">
      <div class="kicker" style="font-size:16px"><span class="mark" style="width:24px;height:24px;margin-right:8px">${icon}</span>Loose Ends for Jira</div>
      <h1 style="font-size:46px;margin-top:16px;max-width:470px">Find every loose end before someone leaves.</h1>
      <p class="muted" style="font-size:19px;line-height:1.5;margin-top:16px;max-width:440px">A gate on the offboarding ticket, successors with evidence, and every change checked after it is made.</p>
      ${regionBox(...TOAST, 500, card + 'right:56px;top:150px')}</div>` },
  { file: 'shot-1-gate.png', w: 1840, h: 900, html: shotPage('gate-blocked') },
  { file: 'shot-2-successors.png', w: 1840, h: 900, html: shotPage('successors') },
  { file: 'shot-3-team.png', w: 1840, h: 900, html: shotPage('team-continuity') },
  { file: 'shot-4-orphans.png', w: 1840, h: 900, html: shotPage('orphan-sweep') },
  { file: 'crop-1-gate-580x330.png', w: 580, h: 330, html: `<div style="width:580px;height:330px;background:#f4f5f7;display:flex;align-items:center;justify-content:center">
      ${regionBox(...TOAST, 520, 'border-radius:8px;box-shadow:0 6px 24px rgba(9,30,66,.18)')}</div>` },
  { file: 'crop-2-successors-580x330.png', w: 580, h: 330, html: cropBox(...SUCCESSORS) },
  { file: 'crop-3-team-580x330.png', w: 580, h: 330, html: cropBox(...TEAM) },
];

// Any installed Chromium will do for still images; set CHROME to pick one.
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
for (const p of pages) {
  const page = await browser.newPage({ viewport: { width: p.w, height: p.h } });
  await page.setContent(`<!doctype html><style>${css}</style>${p.html}`, { waitUntil: 'load' });
  await page.screenshot({ path: resolve(out, p.file), clip: { x: 0, y: 0, width: p.w, height: p.h } });
  await page.close();
  console.log(p.file);
}
await browser.close();
