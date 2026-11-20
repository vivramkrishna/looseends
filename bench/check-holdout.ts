// CI: the holdout must not change without a DECISIONS.md entry (plan §19.1).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { holdoutLock } from './lock';

const expected = readFileSync(join(import.meta.dirname, 'HOLDOUT.lock'), 'utf8').trim();
const actual = holdoutLock();
if (expected !== actual) {
  console.error(`Holdout changed: lock ${expected} != files ${actual}. Re-freezing needs a DECISIONS.md entry.`);
  process.exit(1);
}
console.log(`holdout intact (${actual.slice(0, 12)})`);
