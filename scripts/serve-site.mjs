// Serves the unlock page and the products' built sites on ONE localhost origin, the way aetrixfoundry.com serves them, so
// the apps and the unlock page share browser storage exactly as they will in production. localStorage is not shared across
// origins, so a flow that runs from a product to /unlock/ and back cannot be exercised on two ports. Development only.
//
//   npm run serve:site -- <site-dir>...        (PORT=... to change the port; default 4191)
//
// Each <site-dir> is a product's built site, laid out as it is served (Threadprint's dist-site/ holds threadprint/,
// Annexure's holds annexure/); they are overlaid at the root, earlier ones winning. /unlock/ is always this repository's
// page: from UNLOCK_DIR if set, else dist-unlock/ (a test-mode build) if it exists, else unlock/ (the committed live one).
// A test-mode page is what you want for development, since test keys only work against Dodo's test API.
import { createServer } from 'node:http';
import { existsSync, statSync, createReadStream } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPE = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf',
  '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};

/** The file a request path names under `root`, or null when it is outside it or absent. A directory means its index.html. */
function locate(root, rel) {
  const base = resolve(root);
  let file = normalize(join(base, rel));
  if (file !== base && !file.startsWith(base + sep)) return 'outside';
  try {
    if (statSync(file).isDirectory()) {
      if (!rel.endsWith('/')) return 'redirect';
      file = join(file, 'index.html');
    }
    return statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

/** `unlock` is the unlock page's directory; `sites` are product site directories overlaid at the root. */
export function createSiteServer({ unlock, sites }) {
  return createServer((req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    } catch {
      return void res.writeHead(400).end();
    }
    if (path === '/unlock') return void res.writeHead(301, { Location: '/unlock/' }).end();
    const roots = path.startsWith('/unlock/') ? [[unlock, path.slice('/unlock'.length)]] : sites.map((s) => [s, path]);
    let found = null;
    for (const [root, rel] of roots) {
      const hit = locate(root, rel);
      if (hit === 'outside') return void res.writeHead(403).end();
      if (hit === 'redirect') return void res.writeHead(301, { Location: `${path}/` }).end();
      if (hit) { found = hit; break; }
    }
    if (!found) return void res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    res.writeHead(200, { 'Content-Type': TYPE[extname(found)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(found).pipe(res);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sites = process.argv.slice(2).map((d) => resolve(d));
  const missing = sites.filter((d) => !existsSync(d));
  if (!sites.length || missing.length) {
    console.error(missing.length ? `Not found: ${missing.join(', ')}` : 'Usage: npm run serve:site -- <built-site-dir>...   e.g. ../Instagram\\ Exporter/dist-site');
    process.exit(1);
  }
  const unlock = resolve(process.env.UNLOCK_DIR ?? (existsSync('dist-unlock') ? 'dist-unlock' : 'unlock'));
  const port = Number(process.env.PORT ?? 4191);
  createSiteServer({ unlock, sites }).listen(port, '127.0.0.1', () => {
    console.log(`http://localhost:${port}/  unlock/ from ${unlock}; sites: ${sites.join(', ')}`);
  });
}
