// What the shared unlock page WEARS, as opposed to what it says.
//
// `annexureUnlock.test.ts` guards the words: the static markup may name neither product's noun, and every note takes
// its noun from the pending request. The look went ungoverned, and it drifted the way an ungoverned thing does — the
// page was Threadprint's, Annexure was added to it, and the page kept Threadprint's clothes while swapping in the word
// "Annexure". A buyer leaving Annexure's green-and-paper lander arrived at a lavender card under a violet
// speech-bubble mark, with the word "Annexure" beside it. These tests are the governance the words already had.
//
// The rule: a hue belongs to a product, never to the page. `:root` dresses the page for nobody in particular, because
// before the pending request is read the page genuinely does not know whose it is — and two of its states never find
// out. Each product's hues live behind its own `[data-product=...]` block, and the attribute is set from the request.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { PRODUCTS, type Product } from '../unlock-src/products';
import { start } from '../unlock-src/page';
import { REQUEST_KEY, writeRequest, type AnnexureRequest, type ThreadprintRequest } from '../unlock-src/unlocks';

/**
 * Comments stripped, because this file's own prose names the selectors and the hues it is explaining. Searching the
 * raw text found `:root` inside a comment and then read the NEXT rule's body — which silently turned the assertion
 * that `:root` holds no product hue into an assertion about `@font-face`. A parser that reads documentation as code
 * passes for the wrong reason, which is worse than failing.
 */
const css = () => readFileSync('unlock-src/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const markup = () => readFileSync('unlock-src/index.html', 'utf8');
const themeScript = () => readFileSync('unlock-src/public/theme.js', 'utf8');

/** The declarations of the first rule with this exact selector, lowercased, whitespace squeezed. */
function block(selector: string): string {
  const text = css();
  const at = text.indexOf(selector);
  expect(at, `no rule for ${selector}`).toBeGreaterThan(-1);
  const open = text.indexOf('{', at);
  const close = text.indexOf('}', open);
  return text.slice(open + 1, close).toLowerCase().replace(/\s+/g, ' ');
}

const annexure = (over: Partial<AnnexureRequest> = {}): AnnexureRequest => ({
  id: 'ra', product: 'annexure',
  sketch: Array.from({ length: 12 }, (_, i) => (i + 1).toString(16).padStart(16, '0')),
  title: 'Family chat.txt', at: 1, ...over,
});
const threadprint = (over: Partial<ThreadprintRequest> = {}): ThreadprintRequest =>
  ({ id: 'rt', product: 'threadprint', conversation: '1029', title: 'Jordan Lee', at: 1, ...over });

function mountPage(hash: string) {
  document.documentElement.removeAttribute('data-product');
  document.head.innerHTML = '<link rel="icon" href="mark.svg" type="image/svg+xml">';
  document.body.innerHTML = '<header><img src="mark.svg" alt="" width="36" height="36"><span>Aetrix Foundry</span></header><main id="unlock"></main>';
  start(document, { hash, storage: localStorage, fetch: (() => {
    throw new Error('the theme must be settled without reaching the network');
  }) as unknown as typeof fetch, host: 'https://test.dodopayments.com', now: () => 1 });
}

const themeOf = () => document.documentElement.getAttribute('data-product');
const markOf = () => document.querySelector('header img')!.getAttribute('src');
const faviconOf = () => document.querySelector('link[rel=icon]')!.getAttribute('href');

beforeEach(() => localStorage.clear());

/**
 * Pinned, not derived. Each product's values are copied from that product's OWN landing page tokens, and pinning them
 * here is what makes a later drift in either direction visible: the page quietly restyled, or a lander restyled
 * without its unlock page following. The provenance is in the comment beside each line, so a reader can check it.
 */
const THEMES: Record<Product, { hues: string[]; from: string }> = {
  // threadprint/style.css: --navy #0e1733, --navy-2 #1b2a55, --indigo #6c4cf6. These were `:root`'s values before
  // the page had a second product, so this block existing with these values IS the promise that Threadprint's
  // customers see no change at all.
  threadprint: { hues: ['#0e1733', '#1b2a55', '#6c4cf6'], from: 'threadprint/style.css' },
  // annexure/style.css: --deep #1b2f28, --deep-2 #15241e, --mark-deep #24470f (its focus ring), --band #e9e8e3.
  annexure: { hues: ['#1b2f28', '#15241e', '#24470f'], from: 'annexure/style.css' },
};

describe('the hues belong to the products, not to the page', () => {
  it('gives each product a block of its own, keyed on the attribute the page sets', () => {
    for (const product of Object.keys(PRODUCTS) as Product[]) {
      expect(css(), product).toContain(`[data-product="${product}"]`);
    }
  });

  it.each(Object.entries(THEMES))('dresses %s in its own landing page\'s colours', (product, { hues }) => {
    const rule = block(`[data-product="${product}"]`);
    for (const hue of hues) expect(rule, `${hue} belongs in the ${product} block`).toContain(hue);
  });

  /**
   * The defect this file was written for. Threadprint's violet family sat in `:root`, so it was what EVERY visitor
   * got, Annexure's included, and what the page painted before it knew whose it was.
   */
  it('leaves no product\'s signature hue in :root, where it would dress the other product too', () => {
    const root = block(':root');
    for (const [product, { hues }] of Object.entries(THEMES)) {
      for (const hue of hues) expect(root, `${hue} is ${product}'s, so :root may not hold it`).not.toContain(hue);
    }
    // Threadprint's gradient stops, the loudest of the borrowed clothes.
    for (const hue of ['#a334fa', '#0b6be0', '#4f33d9', '#f3efff', '#e5dcff']) expect(root).not.toContain(hue);
  });

  it('still styles every surface it used to, so nothing is merely deleted', () => {
    const root = block(':root');
    for (const token of ['--ink', '--line', '--focus', '--ground', '--link', '--select', '--btn', '--shadow']) {
      expect(root, `${token} is the page's to define`).toContain(token);
    }
  });
});

describe('the attribute the stylesheet keys on', () => {
  it.each(['annexure', 'threadprint'] as const)('is set to %s from the pending request', (product) => {
    writeRequest(localStorage, product === 'annexure' ? annexure() : threadprint());
    mountPage(product === 'annexure' ? '#r=ra' : '#r=rt');
    expect(themeOf()).toBe(product);
  });

  /**
   * The two states that never learn the product: no storage at all, and a request this page cannot honour. Dressing
   * either in a product's colours is the same false claim the noun rule already forbids in words.
   */
  it('is absent when no request names a product, because the page does not know whose it is', () => {
    mountPage('#r=unknown');
    expect(themeOf()).toBeNull();
  });

  it('is absent for a request whose id does not match the link', () => {
    writeRequest(localStorage, annexure({ id: 'ra' }));
    mountPage('#r=somethingelse');
    expect(themeOf()).toBeNull();
  });
});

describe('the mark beside the product\'s name', () => {
  it.each([['annexure', 'mark-annexure.svg'], ['threadprint', 'mark-threadprint.svg']] as const)(
    'is %s\'s own, in the header and in the tab', (product, file) => {
      writeRequest(localStorage, product === 'annexure' ? annexure() : threadprint());
      mountPage(product === 'annexure' ? '#r=ra' : '#r=rt');
      expect(markOf()).toContain(file);
      expect(faviconOf()).toContain(file);
    });

  it('stays the studio\'s when no product is known', () => {
    mountPage('#r=unknown');
    expect(markOf()).toBe('mark.svg');
    expect(faviconOf()).toBe('mark.svg');
  });

  /**
   * `mark.svg` is the file the build is already checked for, and it is now the studio's own device rather than
   * Threadprint's speech bubbles — the header beside it says "Aetrix Foundry" until a product is known, and a violet
   * Instagram-DM glyph never belonged in the shell that serves both products.
   */
  /**
   * Each one PARSED, not merely containing "<svg". The first draft of the studio mark named the home page's tokens
   * in a comment as `--coral` and `--cream`; two hyphens inside an XML comment are illegal, so the file was a broken
   * image in the header of every unthemed state — and a substring check called it a valid SVG.
   */
  it('ships a file per product, each one parsable, and the default carries neither product\'s gradient', () => {
    for (const f of ['mark.svg', 'mark-threadprint.svg', 'mark-annexure.svg']) {
      const svg = readFileSync(`unlock-src/public/${f}`, 'utf8');
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      expect(doc.querySelector('parsererror')?.textContent ?? null, `${f} is not valid XML`).toBeNull();
      expect(doc.documentElement.tagName, f).toBe('svg');
      expect(doc.querySelectorAll('rect, path, circle, g').length, `${f} draws nothing`).toBeGreaterThan(0);
    }
    const studio = readFileSync('unlock-src/public/mark.svg', 'utf8').toLowerCase();
    for (const hue of ['#a334fa', '#6c4cf6', '#0b6be0', '#c3e86a']) expect(studio).not.toContain(hue);
  });
});

/**
 * Painting the right colours on the FIRST frame, which is the only reason this hint exists. `page.ts` runs from a
 * module script, so it runs after the first paint: without the hint, every visitor would see the page dressed for
 * nobody and then watch it change. The hint is read-only and selective — it honours a request exactly as narrowly as
 * the page does — and it is plain JS in `public/`, copied verbatim, so it is one blocking request and no bundle.
 */
describe('the paint-time hint', () => {
  it('is in the head, blocking, and before the stylesheet it decides the meaning of', () => {
    const html = markup();
    const script = html.indexOf('theme.js');
    const sheet = html.indexOf('style.css');
    expect(script, 'theme.js is not referenced').toBeGreaterThan(-1);
    expect(script).toBeLessThan(sheet);
    expect(html.slice(0, script)).toContain('<head>');
    // Neither `defer` nor `type=module`: both would push it past the first paint and defeat the point.
    const tag = html.slice(html.lastIndexOf('<script', script), html.indexOf('>', script) + 1);
    expect(tag).not.toMatch(/defer|type=["']?module/);
  });

  it('reads the same storage key and the same product names as the page itself', () => {
    const js = themeScript();
    expect(js, 'the hint and unlocks.ts must not drift apart on the key').toContain(REQUEST_KEY);
    for (const product of Object.keys(PRODUCTS)) expect(js, product).toContain(product);
  });

  it('writes nothing: a hint that deleted or repaired a request would be a second source of truth', () => {
    const js = themeScript();
    for (const forbidden of ['setItem', 'removeItem', 'clear(']) expect(js, forbidden).not.toContain(forbidden);
  });
});
