// Renders scripts/og/<name>.html to assets/og-<name>.png (1200×630): the social cards for the pages this repository owns.
// Annexure's and Threadprint's cards are made in their own repositories.
//   npm install --no-save puppeteer-core && node scripts/make-og.mjs     (CHROME_PATH=... to use another Chrome)
// puppeteer-core is not a dependency here: the cards are committed, and nothing else in this repository needs a browser.
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
for (const name of ['home', 'duplex', 'orlo']) {
  await page.goto(`file://${resolve(`scripts/og/${name}.html`)}`, { waitUntil: 'networkidle0' });
  await page.screenshot({ path: resolve(`assets/og-${name}.png`), type: 'png' });
  console.log(`Wrote assets/og-${name}.png`);
}
await browser.close();
