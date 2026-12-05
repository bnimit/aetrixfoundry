// The guard that keeps a test-mode unlock page off the live site. It used to live in Threadprint's site build; the page is
// built and committed here now, so it lives here.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkLive } from '../scripts/check-live.mjs';

const csp = (connect: string) => `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src ${connect}; img-src 'self'">`;
const LIVE = 'https://live.dodopayments.com';
const TEST = 'https://test.dodopayments.com';

function page(html: string, script = 'fetch("https://live.dodopayments.com")') {
  const dir = mkdtempSync(join(tmpdir(), 'unlock-live-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), `<head>${html}</head>`);
  writeFileSync(join(dir, 'assets/index.js'), script);
  return dir;
}

describe('checkLive', () => {
  it('accepts a live page', () => expect(() => checkLive(page(csp(LIVE)))).not.toThrow());

  it('refuses a page whose policy allows the Dodo test host', () => {
    expect(() => checkLive(page(csp(`${LIVE} ${TEST}`)))).toThrow(/test\.dodopayments\.com/);
  });

  it('refuses a page whose script calls the test host, even when the policy is live', () => {
    expect(() => checkLive(page(csp(LIVE), 'fetch("https://test.dodopayments.com")'))).toThrow(/test\.dodopayments\.com/);
  });

  it('refuses a live page whose script names no payment host at all', () => {
    expect(() => checkLive(page(csp(LIVE), 'console.log(1)'))).toThrow(/calls https:\/\/live\.dodopayments\.com/);
  });

  it('refuses a page with no policy at all, and a build that is missing', () => {
    expect(() => checkLive(page('<title>x</title>'))).toThrow(/Content-Security-Policy/);
    expect(() => checkLive(join(tmpdir(), 'no-such-unlock-build'))).toThrow(/missing/);
  });

  it('is run by the command line as well, which fails with the reason', () => {
    const run = (dir: string) => execFileSync('node', [resolve('scripts/check-live.mjs'), dir], { stdio: 'pipe' });
    expect(() => run(page(csp(LIVE)))).not.toThrow();
    expect(() => run(page(csp(`${LIVE} ${TEST}`)))).toThrow(/test\.dodopayments\.com/);
  });
});

describe('the committed unlock/ page, which is what GitHub Pages publishes', () => {
  it('is a live build', () => expect(() => checkLive(resolve('unlock'))).not.toThrow());
});

describe('the build', () => {
  const build = (env: Record<string, string>) => {
    const out = mkdtempSync(join(tmpdir(), 'unlock-build-'));
    execFileSync('npx', ['vite', 'build'], { stdio: 'pipe', env: { ...process.env, ...env, UNLOCK_OUT: out } });
    return out;
  };

  it('a live build passes the guard and a test build does not', () => {
    expect(() => checkLive(build({ DODO_ENV: 'live' }))).not.toThrow();
    expect(() => checkLive(build({ DODO_ENV: 'test' }))).toThrow(/test\.dodopayments\.com/);
  }, 60_000);

  it('carries the page, its fonts and its mark into the build', () => {
    const out = build({ DODO_ENV: 'live' });
    for (const f of ['index.html', 'mark.svg', 'fonts/OFL-GoogleSans.txt']) expect(existsSync(join(out, f)), f).toBe(true);
  }, 60_000);
});
