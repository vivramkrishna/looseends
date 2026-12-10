// Opens the plain recording Chrome on the demo site for the human to sign in (Claude never types credentials).
// Leave the window open afterwards: the recorder attaches to it.
import { ensureChrome } from './browser';

const b = await ensureChrome();
console.log('Chrome is open on the recording profile. Sign in there and leave the window open.');
await b.close();
