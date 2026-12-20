import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const guides = readdirSync('duplex').map((d) => `duplex/${d}/index.html`).filter((f) => existsSync(f));
const pages = ['index.html', 'duplex/index.html', 'privacy/index.html', 'terms/index.html', ...guides];

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe('coral text can be read', () => {
  it.each(pages)('%s', (file) => {
    const html = readFileSync(file, 'utf8');
    const text = html.match(/--coral-text: ?(#[0-9A-F]{6})/i)![1]!;
    const cream = html.match(/--cream: ?(#[0-9A-F]{6})/i)![1]!;
    expect(ratio(text, cream)).toBeGreaterThanOrEqual(4.5);
    // The bright coral is 3:1 on cream: a fill, or text on the one dark panel, and nothing else.
    const bright = html.match(/^.*(?<![-\w])color: ?var\(--coral\).*$/gm) ?? [];
    expect(bright.filter((line) => !line.includes('.install .eyebrow'))).toEqual([]);
  });
});

describe('Orlo\'s page can be read in each of the app\'s themes', () => {
  const html = readFileSync('orlo/index.html', 'utf8');
  const themes = [...html.matchAll(/^ *\[data-theme="(\w+)"\] \{(.*)\}$/gm)];
  it('has all four', () => expect(themes.map((t) => t[1])).toEqual(['daylight', 'dusk', 'night', 'overcast']));
  it.each(themes.map((t) => [t[1]!, t[2]!]))('%s', (_, rules) => {
    const colour = (name: string) => rules.match(new RegExp(`--${name}: ?(#[0-9A-F]{6})`, 'i'))![1]!;
    for (const [text, behind] of [['ink', 'ground'], ['ink', 'panel'], ['muted', 'ground'], ['muted', 'panel'], ['accent', 'ground'], ['on-accent', 'accent']] as const) {
      expect(ratio(colour(text), colour(behind)), `${text} on ${behind}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

it('Orlo\'s markup offers only what can be had today: free, in early access', () => {
  const html = readFileSync('orlo/index.html', 'utf8');
  const app = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .map((m) => JSON.parse(m[1]!)).find((b) => b['@type'] === 'SoftwareApplication');
  const body = html.replace(/<script.*?<\/script>/gs, '');
  // The paid plans are announced, not on sale. When this sentence goes, the plans belong in the markup.
  expect(body).toContain('Orlo is in early access, and it is free while it is.');
  expect(app.offers.price).toBe('0');
  expect(app.offers.availability).toBe('https://schema.org/LimitedAvailability');
});

it('the studio\'s logo is a file that exists', () => {
  expect(readFileSync('index.html', 'utf8')).toContain('https://aetrixfoundry.com/assets/logo.png');
  expect(existsSync('assets/logo.png')).toBe(true);
});
