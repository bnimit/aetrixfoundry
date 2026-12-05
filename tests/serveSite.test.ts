// The shared dev server: the unlock page and both products on one origin, which is the point, since localStorage is not
// shared between origins.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSiteServer } from '../scripts/serve-site.mjs';

const put = (root: string, file: string, text: string) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};

let server: Server;
let origin = '';
beforeAll(async () => {
  const base = mkdtempSync(join(tmpdir(), 'serve-site-'));
  const unlock = join(base, 'unlock');
  const threadprint = join(base, 'tp');
  const annexure = join(base, 'ax');
  put(unlock, 'index.html', 'UNLOCK PAGE');
  put(unlock, 'assets/a.js', 'js');
  put(threadprint, 'threadprint/app/index.html', 'THREADPRINT APP');
  put(threadprint, 'unlock/index.html', 'STALE UNLOCK FROM A PRODUCT SITE');
  put(annexure, 'annexure/app/index.html', 'ANNEXURE APP');
  put(base, 'secret.txt', 'outside every root');
  server = createSiteServer({ unlock, sites: [threadprint, annexure] });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());

const get = (path: string) =>
  new Promise<{ status: number; body: string; type?: string; location?: string }>((resolve, reject) => {
    const u = new URL(origin);
    // `request` with a raw path, because fetch would tidy ".." away before it reached the server.
    request({ host: u.hostname, port: u.port, path }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode!, body, type: res.headers['content-type'], location: res.headers.location }));
    }).on('error', reject).end();
  });

describe('serve-site', () => {
  it('serves the unlock page and both products from one origin', async () => {
    expect((await get('/unlock/')).body).toBe('UNLOCK PAGE');
    expect((await get('/threadprint/app/')).body).toBe('THREADPRINT APP');
    expect((await get('/annexure/app/')).body).toBe('ANNEXURE APP');
  });

  it('serves /unlock/ from this repository’s page, never from a product site', async () => {
    expect((await get('/unlock/')).body).toBe('UNLOCK PAGE');
    expect((await get('/unlock/assets/a.js')).type).toContain('javascript');
  });

  it('sends a directory without its trailing slash to the slash', async () => {
    expect((await get('/unlock')).location).toBe('/unlock/');
    expect((await get('/annexure/app')).location).toBe('/annexure/app/');
  });

  it('answers 404 for what is not there, and 403 for a path that climbs out', async () => {
    expect((await get('/nothing/')).status).toBe(404);
    // The URL parser already flattens ".." and "%2e%2e"; an encoded slash is what gets past it, so that is what to try.
    expect((await get('/unlock/..%2fsecret.txt')).status).toBe(403);
    expect((await get('/threadprint/..%2f..%2fsecret.txt')).status).toBe(403);
    expect((await get('/unlock/../secret.txt')).status).toBe(404);
  });
});
