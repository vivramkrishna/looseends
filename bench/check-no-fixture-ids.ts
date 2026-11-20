// CI: no bench org ids, fixture ids or demo titles in shipped source (I-16 for all of src/).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const banned = [/\bo(9|10)\d\d\d(u|l|twin)/, /org-\d{4}/, /acc-leaver/];
const hits = walk(join(root, 'src')).flatMap((f) => banned.filter((b) => b.test(readFileSync(f, 'utf8'))).map((b) => `${f}: ${b}`));
if (hits.length > 0) { console.error(hits.join('\n')); process.exit(1); }
console.log('no fixture ids in src');
