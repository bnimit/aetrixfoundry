# aetrixfoundry.com

Landing page for Aetrix Foundry, an independent Mac software studio. Static site served via GitHub Pages.

## Setup

```
npm install
git config core.hooksPath .githooks   # once per clone: runs the suite before every push
```

That second line is not optional in spirit, only in enforcement. This repository has no build step and no CI: `git push` onto `main` is the deploy, and GitHub Pages serves the tree exactly as committed. The hook in `.githooks/pre-push` runs `npm test` and `npm run typecheck` first. Git will not install it for you, and nothing in here can check that you ran that line — a clone without it simply has no hook, and `git push --no-verify` skips it for a clone that does. So treat the hook as a reminder with teeth and the list below as the thing you are actually responsible for.

## Before you push

Three parts of this tree are built somewhere else and committed here. Pages serves the committed copy, so a stale copy is a live page that no longer matches its source.

- **`unlock/`** — the shared licence-key page, built from `unlock-src/` by `npm run build:live`. **Guarded:** `tests/checkLive.test.ts` rebuilds it into a temporary directory and fails if the committed output differs, so you cannot change `unlock-src/` and forget to rebuild. If it is red, run `npm run build:live` and commit the result.
- **`threadprint/`** — the Threadprint landing page and app, built in the `Instagram Exporter` repository by `npm run site` (its `site/index.html` plus the price substitution in `scripts/build-site.mjs`) and copied in. **Not guarded:** nothing here can see that repository. Edit the page there and copy the build in; an edit made here is silently reverted by the next build there, which is exactly what happened to the currency-conversion disclosure on 2026-12-05.
- **`annexure/`** — the Annexure site and app, built in the `annexure` repository by `npm run site:live` and copied in from its `dist-site/annexure/`. **Not guarded:** nothing here can see that repository either, so the `threadprint/` rule applies unchanged — edit the page there, rebuild, copy the directory in. Copy `dist-site/annexure/` and nothing else: `dist-site/` also carries a root `index.html` that redirects to `annexure/` so the built site can be served locally, and copied to the root here it would replace this site's home page with a redirect into Annexure. The directory arrived on 2026-12-08 in `eb89534`, which is when the `PENDING` entry for `/annexure/` in `tests/pageClaims.test.ts` was deleted; `/annexure/` has resolved against the tree ever since.

The legal and product pages make claims about what the apps do. `tests/pageClaims.test.ts` reads every shipped page and looks for the shape of the three claims that have gone false here before — what is stored in a browser, what is sent to the payment provider, and when an unlock code can be seen — and resolves every internal link against the tree. A green run means no page makes one of those claims in a shape that detector knows. It does not mean the pages are accurate; only reading them against the code does that.

## The unlock page

`/unlock/` is the licence-key page shared by Threadprint and Annexure. Its source is in `unlock-src/`; `unlock/` is its built output, committed because Pages serves it from there. Nothing else in this repo has a build.

- `npm test`: the page, the sketch rule (against `test-vectors/sketch.json`, byte-identical to Annexure's copy), the dev server, the page claims and the live-build guard.
- `npm run build`: a test-mode page into `dist-unlock/` (not committed).
- `npm run build:live`: the live page into `unlock/`, then `scripts/check-live.mjs` refuses it if it allows `test.dodopayments.com`.
- `npm run serve:site -- <built-site-dir>...`: the page and either product's built site on one localhost origin.
