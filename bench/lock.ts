import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from '../src/shared/hash';

/** sha256 over the sorted holdout files (name + content). */
export function holdoutLock(dir = join(import.meta.dirname, 'orgs', 'holdout')): string {
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  return sha256(files.map((f) => `${f}\n${sha256(readFileSync(join(dir, f), 'utf8'))}`).join('\n'));
}
