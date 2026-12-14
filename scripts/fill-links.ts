// Final URL swap before submitting: puts the YouTube and Devpost URLs into README, VIDEOS.md and DEVPOST.md.
// Usage: npx tsx scripts/fill-links.ts v1=https://youtu.be/… v2=… v3=… devpost=https://devpost.com/software/…
// Marked spots `<!--link:KEY-->…<!--/link-->` become a link (markers stay, so it can run again); `{{YOUTUBE_V1}}`-style
// tokens become the bare URL; the README thumbnail points at V1. Keys without a URL are left as they are.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type Links = Partial<Record<'v1' | 'v2' | 'v3' | 'v4' | 'v5' | 'devpost', string>>;

const label = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

export function fillLinks(text: string, links: Links): string {
  const get = (k: string) => (links as Record<string, string | undefined>)[k.toLowerCase()];
  return text
    .replace(/<!--link:([a-z0-9]+)-->([\s\S]*?)<!--\/link-->/g, (all, k: string) => {
      const url = get(k);
      return url ? `<!--link:${k}-->[${label(url)}](${url})<!--/link-->` : all;
    })
    .replace(/\{\{(?:YOUTUBE_)?(V[1-5]|DEVPOST)\}\}/g, (all, k: string) => get(k) ?? all)
    .replace(/(\(docs\/images\/video-thumbnail\.jpg\)\]\()[^)]*\)/, (all, head: string) => (links.v1 ? `${head}${links.v1})` : all));
}

const FILES = ['README.md', 'docs/submission/VIDEOS.md', 'docs/submission/DEVPOST.md'];

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const links: Links = {};
  for (const arg of process.argv.slice(2)) {
    const [k, ...v] = arg.split('=');
    const url = v.join('=');
    if (!/^https:\/\//.test(url)) throw new Error(`${arg}: expected key=https://…`);
    (links as Record<string, string>)[k!.toLowerCase()] = url;
  }
  const root = resolve(import.meta.dirname, '..');
  for (const f of FILES) {
    const p = resolve(root, f);
    const before = readFileSync(p, 'utf8');
    const after = fillLinks(before, links);
    if (after !== before) writeFileSync(p, after);
    console.log(`${after !== before ? 'updated' : 'unchanged'} ${f}`);
  }
}
