// Render docs/architecture.drawio.svg to a 16:9 PNG still for the videos: npx tsx record/svg2png.ts
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const svg = readFileSync(resolve(import.meta.dirname, '../../docs/architecture.drawio.svg'), 'utf8');
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, colorScheme: 'light' });
await p.setContent(`<html><body style="margin:0;background:#fff;display:flex;align-items:center;justify-content:center;width:1920px;height:1080px">${svg.replace(/^[\s\S]*?<svg/, '<svg').replace(/width="1042px" height="642px"/, 'width="1700" height="1047"')}</body></html>`);
await p.waitForTimeout(800);
await p.screenshot({ path: resolve(import.meta.dirname, '../public/architecture.png') });
await b.close();
console.log('ok');
