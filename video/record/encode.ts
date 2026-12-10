// Encode scenes recorded with LE_DEFER_ENCODE=1: npx tsx record/encode.ts <scene> [...]
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { CLIPS, encodeClip, RAW } from './kit';

for (const name of process.argv.slice(2)) {
  const dir = join(RAW, 'frames', name);
  const list = join(dir, 'list.ffconcat');
  if (!existsSync(list)) { console.log(`skip ${name}: no frames`); continue; }
  encodeClip(list, join(CLIPS, `${name}.mp4`));
  rmSync(dir, { recursive: true, force: true });
  console.log(`encoded ${name}`);
}
