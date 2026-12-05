// Builds the shared unlock page (aetrixfoundry.com/unlock/) from unlock-src/.
//   npm run build        test mode (may also talk to test.dodopayments.com) into dist-unlock/, which is not committed
//   npm run build:live   live mode (DODO_ENV=live) into unlock/, then refuses a page that allows the test host
// unlock/ is the path GitHub Pages serves and is committed: this repo is both the source and the deploy artefact. A test
// build never lands there, so it cannot be committed by accident. UNLOCK_OUT overrides the output directory.
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { DODO_HOST, unlockCsp, type DodoEnv } from './unlock-src/csp';

const env: DodoEnv = process.env.DODO_ENV === 'live' ? 'live' : 'test';

function cspMeta(): Plugin {
  return {
    name: 'unlock-csp',
    apply: 'build',
    transformIndexHtml: (html) => {
      const out = html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${unlockCsp(env)}">`);
      if (!out.includes('Content-Security-Policy')) throw new Error('unlock-csp: no <head> to put the policy in');
      return out;
    },
  };
}

export default defineConfig({
  root: 'unlock-src',
  base: './',
  define: { __DODO_HOST__: JSON.stringify(DODO_HOST[env]) },
  plugins: [cspMeta()],
  build: { outDir: resolve(process.env.UNLOCK_OUT ?? (env === 'live' ? 'unlock' : 'dist-unlock')), emptyOutDir: true, modulePreload: { polyfill: false } },
});
