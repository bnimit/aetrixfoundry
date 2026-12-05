# aetrixfoundry.com

Landing page for Aetrix Foundry, an independent Mac software studio. Static site served via GitHub Pages.

## The unlock page

`/unlock/` is the licence-key page shared by Threadprint and Annexure. Its source is in `unlock-src/`; `unlock/` is its built output, committed because Pages serves it from there. Nothing else in this repo has a build.

- `npm test`: the page, the sketch rule (against `test-vectors/sketch.json`, byte-identical to Annexure's copy), the dev server and the live-build guard.
- `npm run build`: a test-mode page into `dist-unlock/` (not committed).
- `npm run build:live`: the live page into `unlock/`, then `scripts/check-live.mjs` refuses it if it allows `test.dodopayments.com`.
- `npm run serve:site -- <built-site-dir>...`: the page and either product's built site on one localhost origin.
