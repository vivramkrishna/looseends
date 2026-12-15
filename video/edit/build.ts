// Build a render timeline for one video: script scenes + narration timings + recorded clip events + shot list.
// Usage: npx tsx edit/build.ts v1   → public/timeline/v1.json, out/v1.srt, out/v1-chapters.txt
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Box, ClipPoint, Shot, Timeline, TimelineScene } from './types';

const ROOT = resolve(import.meta.dirname, '..');
const FPS = 30;
const PAD_AFTER = 0.55; // seconds of picture after the narration ends
const MIN_SCENE = 2.5;

type ClipLog = { duration: number; viewport: { width: number; height: number }; events: { t: number; kind: string; name?: string; box?: Box }[] };

export function parseScript(md: string) {
  const scenes: { id: string; narration: string; caption: string; sec: number; chapter?: string }[] = [];
  let chapter: string | undefined;
  for (const line of md.split('\n')) {
    const h = /^## Chapter \d+ · (.+?)(?: \(.*\))?$/.exec(line.trim());
    if (h) chapter = h[1];
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (cells.length >= 6 && /^v\d-\d+$/.test(cells[0]!)) {
      scenes.push({ id: cells[0]!, narration: cells[1]!.replace('⟲', '').trim(), caption: cells[3] === '—' ? '' : cells[3]!, sec: Number(cells[5]) || 0, chapter });
      chapter = undefined;
    }
  }
  return scenes;
}

function resolvePoint(p: ClipPoint | undefined, log: ClipLog, dflt: number): number {
  if (p === undefined || p === 'start') return p === undefined ? dflt : 0;
  if (p === 'end') return log.duration;
  if (typeof p === 'number') return p;
  const m = /^([a-z][\w-]*?)(?:#(\d+))?([+-]\d+(?:\.\d+)?)?$/.exec(p);
  if (!m) throw new Error(`bad clip point ${p}`);
  const [, name, nth, off] = m;
  const hits = log.events.filter((e) => (e.kind === 'marker' ? e.name === name : e.kind === name));
  const hit = hits[(Number(nth) || 1) - 1];
  if (!hit) throw new Error(`no event ${name}#${nth ?? 1} in clip (have ${log.events.map((e) => e.name ?? e.kind).join(', ')})`);
  return Math.max(0, Math.min(log.duration, hit.t + Number(off ?? 0)));
}

/** Pad a box to 16:9 and keep it inside the viewport; null means full frame. */
export function frameBox(b: Box, vp: { width: number; height: number }, minWidth = 700): Box | null {
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  let w = Math.max(b.width * 1.5, b.height * 1.5 * (16 / 9), minWidth);
  if (w >= vp.width * 0.92) return null;
  w = Math.min(w, vp.width);
  const h = (w * 9) / 16;
  const x = Math.min(Math.max(0, cx - w / 2), vp.width - w);
  const y = Math.min(Math.max(0, cy - h / 2), vp.height - h);
  return { x, y, width: w, height: h };
}

function zoomsFor(shot: Extract<Shot, { clip: string }>, log: ClipLog, from: number, to: number, rate: number) {
  const vp = log.viewport;
  const z = shot.zoom ?? 'auto';
  if (z === 'none') return [{ t: 0, box: null }];
  if (typeof z === 'object') return [{ t: 0, box: frameBox(z, vp, 300) }];
  if (z !== 'auto') {
    const ev = log.events.find((e) => e.kind === 'marker' && e.name === z && e.box);
    return [{ t: 0, box: ev?.box ? frameBox(ev.box, vp) : null }];
  }
  const keys: { t: number; box: Box | null }[] = [{ t: 0, box: null }];
  for (const e of log.events) {
    if (!e.box || e.t < from - 0.3 || e.t > to) continue;
    const t = Math.max(0, (e.t - from) / rate - 0.6);
    const box = frameBox(e.box, vp);
    const last = keys[keys.length - 1]!;
    if (t - last.t < 1.2) keys[keys.length - 1] = { t: last.t, box };
    else keys.push({ t, box });
  }
  return keys;
}

function main(video: string) {
  const scriptFile = readFileSync(join(ROOT, 'scripts', `${scriptName(video)}`), 'utf8');
  const title = /^# (.+)$/m.exec(scriptFile)?.[1] ?? video;
  const scenes = parseScript(scriptFile);
  const voicePath = join(ROOT, 'public/voice', `${video}.json`);
  const voice: Record<string, { file: string; duration: number; sentences: { text: string; start: number; end: number }[] }> =
    existsSync(voicePath) ? Object.fromEntries((JSON.parse(readFileSync(voicePath, 'utf8')) as { id: string }[]).map((v) => [v.id, v as never])) : {};
  const shots: Record<string, Shot> = JSON.parse(readFileSync(join(ROOT, 'edit/shots', `${video}.json`), 'utf8'));
  const out: TimelineScene[] = [];
  let t = 0;
  const missing: string[] = [];
  for (const sc of scenes) {
    const shot = shots[sc.id];
    if (!shot) throw new Error(`${sc.id}: no shot in edit/shots/${video}.json`);
    const v = sc.narration ? voice[sc.id] : undefined; // a scene with no narration plays its own sound (or silence)
    const narr = v ? v.duration : sc.sec;
    let duration = Math.max(MIN_SCENE, narr + PAD_AFTER);
    const scene: TimelineScene = {
      id: sc.id, start: t, duration, shot, label: sc.caption || undefined, chapter: sc.chapter,
      audio: v ? { file: v.file, duration: v.duration } : undefined,
      captions: v ? v.sentences : [],
    };
    if ('code' in shot) {
      const src = readFileSync(join(ROOT, '..', shot.code.file), 'utf8').split('\n');
      shot.code.lines = src.slice(shot.code.from - 1, shot.code.to);
    }
    if ('clip' in shot) {
      const logPath = join(ROOT, 'public/clips', `${shot.clip}.json`);
      if (!existsSync(logPath)) {
        missing.push(shot.clip);
      } else {
        const log: ClipLog = JSON.parse(readFileSync(logPath, 'utf8'));
        const from = resolvePoint(shot.from, log, 0);
        const to = resolvePoint(shot.to, log, log.duration);
        const seg = Math.max(0.5, to - from);
        let rate = Math.min(Math.max(seg / duration, 1), shot.maxRate ?? 3);
        if (seg / rate > duration) duration = seg / rate;
        rate = Math.round(rate * 100) / 100;
        scene.duration = duration;
        scene.clip = { src: `clips/${shot.clip}.mp4`, from, to, rate, zooms: zoomsFor(shot, log, from, to, rate), viewport: log.viewport };
      }
    }
    if ('video' in shot) {
      // An outside video, already cropped to 16:9 by ffmpeg (see PROJECT_STATUS.md). Played like a clip.
      const from = shot.from ?? 0;
      const seg = Math.max(0.5, (shot.to ?? from + duration) - from);
      // With its own audio the clip plays at normal speed and sets the scene length.
      let rate = shot.audio ? 1 : Math.min(Math.max(seg / duration, 1), shot.maxRate ?? 3);
      if (seg / rate > duration || shot.audio) duration = seg / rate;
      rate = Math.round(rate * 100) / 100;
      scene.duration = duration;
      const vp = { width: 1920, height: 1080 };
      scene.clip = { src: shot.video, from, to: from + seg, rate, zooms: shot.zoom ? [{ t: 0.6, box: shot.zoom }] : [], viewport: vp, audio: shot.audio };
    }
    scene.duration = Math.round(scene.duration * FPS) / FPS;
    out.push(scene);
    t += scene.duration;
  }
  const tl: Timeline = { video, title, fps: FPS, width: 1920, height: 1080, duration: t, scenes: out, framed: true };
  mkdirSync(join(ROOT, 'public/timeline'), { recursive: true });
  writeFileSync(join(ROOT, 'public/timeline', `${video}.json`), JSON.stringify(tl, null, 1));
  mkdirSync(join(ROOT, 'out'), { recursive: true });
  writeFileSync(join(ROOT, 'out', `${video}.srt`), srt(out));
  const chapters = out.filter((s) => s.chapter).map((s) => `${stamp(s.start)} ${s.chapter}`);
  if (chapters.length) writeFileSync(join(ROOT, 'out', `${video}-chapters.txt`), chapters.join('\n') + '\n');
  console.log(`${video}: ${out.length} scenes, ${(t / 60).toFixed(2)} min${missing.length ? `, MISSING clips: ${[...new Set(missing)].join(', ')}` : ''}`);
}

function scriptName(video: string) {
  const names: Record<string, string> = { v1: 'v1-submission.md', v2: 'v2-judge-walkthrough.md', v3: 'v3-feature-guide.md', v4: 'v4-architecture.md', v5: 'v5-without-loose-ends.md' };
  return names[video]!;
}

const stamp = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function srtTime(s: number) {
  const ms = Math.round(s * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}
function srt(scenes: TimelineScene[]) {
  let n = 0;
  const rows: string[] = [];
  for (const s of scenes) for (const c of s.captions) rows.push(`${++n}\n${srtTime(s.start + c.start)} --> ${srtTime(s.start + c.end)}\n${c.text}\n`);
  return rows.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) for (const v of process.argv.slice(2)) main(v);
