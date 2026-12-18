import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Every indexable page has a card of its own product, the file is really published, and it is the size the page states.
// Annexure's and Threadprint's pages are built elsewhere, but their files are served from here, so they are read here too.
const SITE = 'https://aetrixfoundry.com/';
const WITHOUT = new Set(['privacy/', 'terms/']); // legal pages: nobody shares them for a picture
const paths = [...readFileSync('sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/aetrixfoundry\.com\/([^<]*)<\/loc>/g)].map((m) => m[1]!);
const card = (path: string) =>
  path.startsWith('annexure/') ? 'annexure/img/og.png'
  : path.startsWith('threadprint/') ? 'threadprint/img/og.png'
  : `assets/og-${path.split('/')[0] || 'home'}.png`;

describe('social cards', () => {
  it('reads the pages from the sitemap', () => expect(paths.length).toBeGreaterThanOrEqual(22));

  it.each(paths.filter((p) => !WITHOUT.has(p)))('/%s', (path) => {
    const html = readFileSync(`${path}index.html`, 'utf8');
    const meta = (name: string) => new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1];
    expect(meta('og:image')).toBe(SITE + card(path));
    expect(meta('twitter:card')).toBe('summary_large_image');
    const png = readFileSync(card(path));
    expect(png.toString('latin1', 1, 4)).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect([meta('og:image:width'), meta('og:image:height')]).toEqual(['1200', '630']);
  });
});
