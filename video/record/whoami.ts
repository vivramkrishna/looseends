// Prints whether the recording Chrome is signed in to the demo site (display name only).
import { launch, SITE } from './browser';

const ctx = await launch();
const r = await ctx.request.get(`${SITE}/rest/api/3/myself`);
const j = r.ok() ? await r.json() : {};
console.log(j.accountId ? `SIGNED_IN as ${j.displayName}` : `NOT_SIGNED_IN (${r.status()})`);
await ctx.browser()?.close();
