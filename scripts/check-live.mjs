// Refuses an unlock page that is not fit to be published. Carried over from Threadprint's site build, where it stopped a
// test-mode unlock page reaching production: a page that allows test.dodopayments.com talks to Dodo's test API, which
// rejects every real licence key, so every paying customer would be told their key is invalid.
//
// Threadprint's repository can no longer check this, because the page is no longer its output; it is built and committed
// here. So the check lives here, and runs at the end of `npm run build:live` and in `npm test` (against the committed unlock/).
//
//   node scripts/check-live.mjs [dir]      dir defaults to unlock/
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEST_HOST = 'test.dodopayments.com';
const LIVE_HOST = 'https://live.dodopayments.com';

/** Throws, naming what is wrong, unless the built page in `dir` is a live build. */
export function checkLive(dir = 'unlock') {
  const index = join(dir, 'index.html');
  if (!existsSync(index)) throw new Error(`Live unlock page: ${index} is missing. Run \`npm run build:live\`.`);
  const html = readFileSync(index, 'utf8');
  if (html.includes(TEST_HOST)) {
    throw new Error(`Live unlock page: ${index} allows ${TEST_HOST}. Rebuild it with \`npm run build:live\` (DODO_ENV=live).`);
  }
  if (!html.includes('Content-Security-Policy') || !html.includes(`connect-src ${LIVE_HOST}`)) {
    throw new Error(`Live unlock page: ${index} carries no Content-Security-Policy that allows ${LIVE_HOST}.`);
  }
  // The host the page's script calls is baked into the bundle separately from the policy; check it too.
  const assets = join(dir, 'assets');
  const scripts = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.js')) : [];
  if (!scripts.length) throw new Error(`Live unlock page: ${assets} holds no script.`);
  let namesLive = false;
  for (const f of scripts) {
    const js = readFileSync(join(assets, f), 'utf8');
    if (js.includes(TEST_HOST)) {
      throw new Error(`Live unlock page: ${join(assets, f)} calls ${TEST_HOST}. Rebuild it with \`npm run build:live\` (DODO_ENV=live).`);
    }
    if (js.includes(LIVE_HOST)) namesLive = true;
  }
  // A bundle that names no payment host would fail every activation; a real live build carries the host as a plain literal.
  if (!namesLive) throw new Error(`Live unlock page: no script in ${assets} calls ${LIVE_HOST}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const dir = resolve(process.argv[2] ?? 'unlock');
    checkLive(dir);
    console.log(`${dir} is a live build.`);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
