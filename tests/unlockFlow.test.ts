import { beforeEach, describe, it, expect } from 'vitest';
import { addUnlock, isUnlocked, readRequest, readUnlocks, writeRequest, type UnlockRequest } from '../unlock-src/unlocks';
import { runUnlock } from '../unlock-src/flow';

const HOST = 'https://test.dodopayments.com';
const req: UnlockRequest = { id: 'r1', product: 'threadprint', conversation: '1029517258446062', title: 'Jordan Lee', at: 1 };

type Reply = [number, unknown] | 'reject';
function fakeFetch(routes: Record<string, Reply | Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    const path = url.replace(HOST, '');
    calls.push({ path, body: JSON.parse(String(init.body)) });
    const r = routes[path];
    const reply = (Array.isArray(r) && Array.isArray(r[0]) ? (r as Reply[]).shift() : r) as Reply | undefined;
    if (!reply || reply === 'reject') throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(reply[1]), { status: reply[0] });
  }) as unknown as typeof fetch;
  return Object.assign(fn, { calls });
}
const tp = (conversation: string): UnlockRequest => ({ ...req, conversation });
const deps = (f: typeof fetch) => ({ storage: localStorage, fetch: f, host: HOST, now: () => 42 });

beforeEach(() => {
  localStorage.clear();
  writeRequest(localStorage, req);
});

describe('runUnlock', () => {
  it('activates a plain key with only the key and a random label, stores it and returns the unlock code', async () => {
    const f = fakeFetch({ '/licenses/activate': [200, { id: 'lki_9' }] });
    const out = await runUnlock('  KEY-1  ', req, deps(f));
    expect(out).toEqual({ kind: 'unlocked', code: 'KEY-1.lki_9' });
    expect(f.calls).toEqual([{ path: '/licenses/activate', body: { license_key: 'KEY-1', name: expect.stringMatching(/^threadprint-[a-z0-9]{8}$/) } }]);
    expect(readUnlocks(localStorage, 'threadprint')).toEqual([{ product: 'threadprint', conversation: req.conversation, key: 'KEY-1', instance: 'lki_9', at: 42 }]);
    expect(readRequest(localStorage, req.id)).toBeNull();
  });

  it('reports the activation limit on 422 and stores nothing', async () => {
    const out = await runUnlock('KEY-1', req, deps(fakeFetch({ '/licenses/activate': [422, { message: 'limit' }] })));
    expect(out).toEqual({ kind: 'limit' });
    expect(isUnlocked(localStorage, tp(req.conversation))).toBe(false);
  });

  it('reports an invalid key on other client errors', async () => {
    for (const status of [400, 403, 404]) {
      expect(await runUnlock('KEY-1', req, deps(fakeFetch({ '/licenses/activate': [status, {}] })))).toEqual({ kind: 'invalid' });
    }
  });

  it('reports a network problem when the request fails or the service errors', async () => {
    expect(await runUnlock('KEY-1', req, deps(fakeFetch({ '/licenses/activate': 'reject' })))).toEqual({ kind: 'network' });
    expect(await runUnlock('KEY-1', req, deps(fakeFetch({ '/licenses/activate': [503, {}] })))).toEqual({ kind: 'network' });
  });

  it('moves an unlock: deactivates the old instance, then activates', async () => {
    const f = fakeFetch({ '/licenses/deactivate': [200, {}], '/licenses/activate': [200, { id: 'lki_new' }] });
    const out = await runUnlock('KEY-1.lki_old', req, deps(f));
    expect(f.calls.map((c) => c.path)).toEqual(['/licenses/deactivate', '/licenses/activate']);
    expect(f.calls[0].body).toEqual({ license_key: 'KEY-1', license_key_instance_id: 'lki_old' });
    expect(out).toEqual({ kind: 'unlocked', code: 'KEY-1.lki_new' });
  });

  it('continues to activate when the old instance is already gone', async () => {
    const f = fakeFetch({ '/licenses/deactivate': [404, {}], '/licenses/activate': [200, { id: 'lki_new' }] });
    expect(await runUnlock('KEY-1.lki_old', req, deps(f))).toEqual({ kind: 'unlocked', code: 'KEY-1.lki_new' });
  });

  it('does not call Dodo for a conversation already unlocked here', async () => {
    addUnlock(localStorage, { product: 'threadprint', conversation: req.conversation, key: 'K', instance: 'lki_1', at: 1 });
    const f = fakeFetch({});
    expect(await runUnlock('KEY-1', req, deps(f))).toEqual({ kind: 'already' });
    expect(f.calls).toEqual([]);
  });

  it('treats an empty key as invalid without calling Dodo', async () => {
    const f = fakeFetch({});
    expect(await runUnlock('   ', req, deps(f))).toEqual({ kind: 'invalid' });
    expect(f.calls).toEqual([]);
  });

  it('never sends the conversation id or title', async () => {
    const f = fakeFetch({ '/licenses/deactivate': [200, {}], '/licenses/activate': [200, { id: 'lki_new' }] });
    await runUnlock('KEY-1.lki_old', req, deps(f));
    const sent = JSON.stringify(f.calls.map((c) => c.body));
    expect(sent).not.toContain(req.conversation);
    expect(sent).not.toContain(req.title);
  });

  it('moving a code within this browser takes the unlock off the conversation it came from', async () => {
    addUnlock(localStorage, { product: 'threadprint', conversation: 'A', key: 'KEY-1', instance: 'lki_old', at: 1 });
    const f = fakeFetch({ '/licenses/deactivate': [200, {}], '/licenses/activate': [200, { id: 'lki_new' }] });
    await runUnlock('KEY-1.lki_old', req, deps(f));
    expect(isUnlocked(localStorage, tp('A'))).toBe(false);
    expect(isUnlocked(localStorage, tp(req.conversation))).toBe(true);
  });
});
