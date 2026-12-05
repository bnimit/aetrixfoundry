// The unlock page for both products: the product registry, the Annexure flow, and the promise that writing one
// product's unlock never disturbs the other's.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { PRODUCTS } from '../unlock-src/products';
import { runUnlock } from '../unlock-src/flow';
import { start } from '../unlock-src/page';
import { UNLOCKS_KEY, addUnlock, isUnlocked, readUnlocks, writeRequest, type AnnexureRequest, type ThreadprintRequest } from '../unlock-src/unlocks';

const HOST = 'https://test.dodopayments.com';

/** n fixed-width hex fingerprints, ascending, like a sketch of an n-message chat. */
const sketch = (n: number, from = 0): string[] => Array.from({ length: n }, (_, i) => (from + i + 1).toString(16).padStart(16, '0'));

const annexure = (over: Partial<AnnexureRequest> = {}): AnnexureRequest => ({ id: 'ra', product: 'annexure', sketch: sketch(12), title: 'Family chat.txt', at: 1, ...over });
const threadprint = (over: Partial<ThreadprintRequest> = {}): ThreadprintRequest => ({ id: 'rt', product: 'threadprint', conversation: '1029', title: 'Jordan Lee', at: 1, ...over });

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
const okFetch = () => fakeFetch({ '/licenses/activate': [200, { id: 'lki_9' }] });
const deps = (f: typeof fetch) => ({ storage: localStorage, fetch: f, host: HOST, now: () => 42 });

const settle = () => new Promise((r) => setTimeout(r, 0));
function mountPage(hash: string, f: typeof fetch = okFetch()) {
  document.body.innerHTML = '<header><span>Threadprint</span></header><main id="unlock"></main>';
  start(document, { hash, storage: localStorage, fetch: f, host: HOST, now: () => 1 });
  return document.getElementById('unlock')!;
}
async function submit(root: HTMLElement, text: string) {
  root.querySelector('input')!.value = text;
  root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  await settle();
}
const stored = (): unknown[] => JSON.parse(localStorage.getItem(UNLOCKS_KEY) ?? '[]');

beforeEach(() => localStorage.clear());

/**
 * One page, two products, two nouns. Annexure's unit is a "chat", WhatsApp's own word; Threadprint's is a
 * "conversation", Instagram's. Every note the reader is shown has to take the noun from the pending request, and the
 * static markup — served before any script runs, and to both — has to carry neither.
 */
describe('the noun the shared page shows', () => {
  it('comes from the registry, one word per product', () => {
    expect(PRODUCTS.threadprint.unit).toBe('conversation');
    expect(PRODUCTS.annexure.unit).toBe('chat');
  });

  it('is absent from the static markup, which is served to both products and before any script', () => {
    const markup = readFileSync('unlock-src/index.html', 'utf8');
    expect(markup).toContain('<title>Unlock · Aetrix Foundry</title>');
    expect(markup).toContain('<h1>Unlock</h1>');
    // Only the comment that explains why may mention either word.
    const withoutComments = markup.replace(/<!--[\s\S]*?-->/g, '');
    expect(withoutComments).not.toMatch(/conversation|\bchat\b/i);
  });

  it('follows the request on the pack note and the fine print: a chat for Annexure', async () => {
    writeRequest(localStorage, annexure());
    const used = fakeFetch({ '/licenses/activate': [422, {}] });
    const root = mountPage('#r=ra', used);
    expect(root.textContent).toContain('Nothing about your chat is sent — it stays in the other tab and never leaves your computer.');
    await submit(root, 'KEY-1');
    expect(root.textContent).toContain('This key has already unlocked a chat.');
    expect(root.textContent).toContain('A pack key unlocks up to 5 chats.');
    expect(root.textContent).not.toContain('conversation');
  });

  it('follows the request on the pack note and the fine print: a conversation for Threadprint', async () => {
    writeRequest(localStorage, threadprint());
    const used = fakeFetch({ '/licenses/activate': [422, {}] });
    const root = mountPage('#r=rt', used);
    expect(root.textContent).toContain('Nothing about your conversation is sent — it stays in the other tab and never leaves your computer.');
    await submit(root, 'KEY-1');
    // Threadprint has a five-pack of its own, so the sentence stays; only its noun moves.
    expect(root.textContent).toContain('This key has already unlocked a conversation.');
    expect(root.textContent).toContain('A pack key unlocks up to 5 conversations.');
    expect(root.textContent).not.toContain('chat');
  });

  it('says "chat" when a chat is too short to recognise again', () => {
    writeRequest(localStorage, annexure({ sketch: sketch(3) }));
    const root = mountPage('#r=ra');
    expect(root.textContent).toContain('This chat is too short to unlock. Annexure recognises a chat again by what it contains');
    expect(root.textContent).not.toContain('conversation');
  });

  it('names both words when there is no request, because it cannot know whose page it is', () => {
    const root = mountPage('');
    expect(root.textContent).toContain('Open this page from “I have a key” in Threadprint or Annexure.');
    expect(root.textContent).toContain('It tells this page which conversation or chat to unlock.');
  });
});

describe('the product registry', () => {
  it('names each product', () => {
    expect(PRODUCTS.threadprint.name).toBe('Threadprint');
    expect(PRODUCTS.annexure.name).toBe('Annexure');
  });

  it('threadprint matches by string equality of the conversation, and by nothing cleverer', () => {
    const entry = { product: 'threadprint', conversation: '1029', key: 'K', instance: 'i', at: 1 } as const;
    expect(PRODUCTS.threadprint.matches(entry, threadprint())).toBe(true);
    expect(PRODUCTS.threadprint.matches(entry, threadprint({ conversation: '01029' }))).toBe(false);
    expect(PRODUCTS.threadprint.matches(entry, threadprint({ conversation: '1029 ' }))).toBe(false);
  });

  it('annexure matches by the sketch rule, not by equality', () => {
    const entry = { product: 'annexure', sketch: sketch(12), key: 'K', instance: 'i', at: 1 } as const;
    expect(PRODUCTS.annexure.matches(entry, annexure())).toBe(true);
    expect(PRODUCTS.annexure.matches(entry, annexure({ sketch: sketch(12, 1000) }))).toBe(false);
  });

  it('never matches across products', () => {
    const tp = { product: 'threadprint', conversation: '1029', key: 'K', instance: 'i', at: 1 } as const;
    const ax = { product: 'annexure', sketch: sketch(12), key: 'K', instance: 'i', at: 1 } as const;
    expect(PRODUCTS.threadprint.matches(tp, annexure())).toBe(false);
    expect(PRODUCTS.annexure.matches(ax, threadprint())).toBe(false);
  });

  it('refuses a sketch of 8 or fewer, which can never match anything, itself included; 9 is the first workable length', () => {
    expect(PRODUCTS.annexure.usable(annexure({ sketch: sketch(8) }))).toBe(false);
    expect(PRODUCTS.annexure.usable(annexure({ sketch: sketch(9) }))).toBe(true);
    expect(PRODUCTS.threadprint.usable(threadprint())).toBe(true);
  });
});

describe('unlocking an Annexure chat', () => {
  it('renders "Unlocking: <title> in Annexure"', () => {
    writeRequest(localStorage, annexure());
    expect(mountPage('#r=ra').textContent).toContain('Unlocking: Family chat.txt in Annexure');
  });

  it('names Annexure in the header when the request is Annexure’s, and Threadprint when it is Threadprint’s', () => {
    writeRequest(localStorage, annexure());
    mountPage('#r=ra');
    expect(document.querySelector('header span')!.textContent).toBe('Annexure');
    writeRequest(localStorage, threadprint());
    mountPage('#r=rt');
    expect(document.querySelector('header span')!.textContent).toBe('Threadprint');
  });

  it('stops without activating when this chat is already unlocked', async () => {
    writeRequest(localStorage, annexure());
    addUnlock(localStorage, { product: 'annexure', sketch: sketch(12), key: 'K', instance: 'lki_1', at: 1 });
    const f = okFetch();
    const root = mountPage('#r=ra', f);
    // "chat", not "conversation": this page serves both products and WhatsApp's own word is "chat". The sibling test
    // below pins Threadprint's noun on the same message, so neither can be changed to a word that fits only one.
    expect(root.textContent).toContain('This chat is already unlocked in this browser.');
    expect(root.textContent).not.toContain('conversation');
    expect(root.querySelector('form')).toBeNull();
    expect(await runUnlock('KEY-1', annexure(), deps(f))).toEqual({ kind: 'already' });
    expect(f.calls).toEqual([]);
  });

  it('stops without activating when a threadprint conversation is already unlocked', async () => {
    writeRequest(localStorage, threadprint());
    addUnlock(localStorage, { product: 'threadprint', conversation: '1029', key: 'K', instance: 'lki_1', at: 1 });
    const f = okFetch();
    const root = mountPage('#r=rt', f);
    // Threadprint keeps "conversation": Instagram's word, and the noun its paying customers have always been shown.
    expect(root.textContent).toContain('This conversation is already unlocked in this browser.');
    expect(root.textContent).not.toContain('chat');
    expect(await runUnlock('KEY-1', threadprint(), deps(f))).toEqual({ kind: 'already' });
    expect(f.calls).toEqual([]);
  });

  it('does not treat one product’s unlock as the other’s', () => {
    addUnlock(localStorage, { product: 'annexure', sketch: sketch(12), key: 'K', instance: 'i', at: 1 });
    addUnlock(localStorage, { product: 'threadprint', conversation: '1029', key: 'K2', instance: 'i2', at: 1 });
    expect(isUnlocked(localStorage, annexure())).toBe(true);
    expect(isUnlocked(localStorage, threadprint())).toBe(true);
    expect(isUnlocked(localStorage, annexure({ sketch: sketch(12, 1000) }))).toBe(false);
    expect(isUnlocked(localStorage, threadprint({ conversation: '7' }))).toBe(false);
    localStorage.clear();
    addUnlock(localStorage, { product: 'annexure', sketch: sketch(12), key: 'K', instance: 'i', at: 1 });
    expect(isUnlocked(localStorage, threadprint())).toBe(false);
  });

  it('activates with an instance named annexure-<8 chars>', async () => {
    const f = okFetch();
    await runUnlock('KEY-1', annexure(), deps(f));
    expect(f.calls).toEqual([{ path: '/licenses/activate', body: { license_key: 'KEY-1', name: expect.stringMatching(/^annexure-[a-z0-9]{8}$/) } }]);
  });

  it('writes an annexure entry carrying sketch, not conversation', async () => {
    expect(await runUnlock('KEY-1', annexure(), deps(okFetch()))).toEqual({ kind: 'unlocked', code: 'KEY-1.lki_9' });
    expect(stored()).toEqual([{ product: 'annexure', sketch: sketch(12), key: 'KEY-1', instance: 'lki_9', at: 42 }]);
    expect(stored()[0]).not.toHaveProperty('conversation');
    expect(readUnlocks(localStorage, 'annexure')).toHaveLength(1);
  });

  it('never sends the sketch or the title to Dodo', async () => {
    const f = fakeFetch({ '/licenses/deactivate': [200, {}], '/licenses/activate': [200, { id: 'lki_new' }] });
    await runUnlock('KEY-1.lki_old', annexure(), deps(f));
    const sent = JSON.stringify(f.calls.map((c) => c.body));
    expect(sent).not.toContain(sketch(12)[0]);
    expect(sent).not.toContain('Family chat');
  });

  it('shows the move hint on a 422', async () => {
    writeRequest(localStorage, annexure());
    const root = mountPage('#r=ra', fakeFetch({ '/licenses/activate': [422, {}] }));
    await submit(root, 'KEY-1');
    expect(root.textContent).toContain('paste the unlock code you were shown then');
    expect(stored()).toEqual([]);
  });

  it('deactivates then activates for an unlock code containing a dot', async () => {
    const f = fakeFetch({ '/licenses/deactivate': [200, {}], '/licenses/activate': [200, { id: 'lki_new' }] });
    expect(await runUnlock('KEY-1.lki_old', annexure(), deps(f))).toEqual({ kind: 'unlocked', code: 'KEY-1.lki_new' });
    expect(f.calls.map((c) => c.path)).toEqual(['/licenses/deactivate', '/licenses/activate']);
    expect(f.calls[0].body).toEqual({ license_key: 'KEY-1', license_key_instance_id: 'lki_old' });
  });

  it('moving a code within this browser takes the unlock off the Annexure chat it came from', async () => {
    addUnlock(localStorage, { product: 'annexure', sketch: sketch(12, 1000), key: 'KEY-1', instance: 'lki_old', at: 1 });
    const f = fakeFetch({ '/licenses/deactivate': [200, {}], '/licenses/activate': [200, { id: 'lki_new' }] });
    await runUnlock('KEY-1.lki_old', annexure(), deps(f));
    expect(isUnlocked(localStorage, annexure({ sketch: sketch(12, 1000) }))).toBe(false);
    expect(isUnlocked(localStorage, annexure())).toBe(true);
  });

  it('shows the retry message on a network error', async () => {
    writeRequest(localStorage, annexure());
    const root = mountPage('#r=ra', fakeFetch({ '/licenses/activate': 'reject' }));
    await submit(root, 'KEY-1');
    expect(root.textContent).toContain('Couldn’t reach the payment service. Check your connection and try again.');
  });

  it('refuses a chat too short to be recognised again, without asking for a key or calling Dodo', async () => {
    const short = annexure({ sketch: sketch(8) });
    writeRequest(localStorage, short);
    const f = okFetch();
    const root = mountPage('#r=ra', f);
    expect(root.textContent).toContain('too short');
    expect(root.querySelector('form')).toBeNull();
    expect(await runUnlock('KEY-1', short, deps(f))).toEqual({ kind: 'too-short' });
    expect(f.calls).toEqual([]);
    expect(stored()).toEqual([]);
  });

  it('accepts the first workable length, nine', async () => {
    const nine = annexure({ sketch: sketch(9) });
    writeRequest(localStorage, nine);
    const root = mountPage('#r=ra');
    expect(root.querySelector('form')).not.toBeNull();
    await submit(root, 'KEY-1');
    expect(isUnlocked(localStorage, nine)).toBe(true);
  });

  it('treats a request whose sketch is not a list of strings as no request at all', () => {
    for (const bad of [undefined, 'abc', [1, 2], null]) {
      localStorage.setItem('aetrix.unlockRequest.v1', JSON.stringify({ id: 'ra', product: 'annexure', sketch: bad, title: 'x', at: 1 }));
      expect(mountPage('#r=ra').textContent).toContain('Open this page from');
    }
  });
});

describe('copy that names a product', () => {
  it('names the right product in the success copy for each product', async () => {
    writeRequest(localStorage, annexure());
    let root = mountPage('#r=ra');
    await submit(root, 'KEY-1');
    expect(root.textContent).toContain('Unlocked. You can close this tab and export from Annexure.');
    expect(root.textContent).toContain('Annexure also shows it again next to Export PDF.');
    expect(root.textContent).not.toContain('Threadprint');

    localStorage.clear();
    writeRequest(localStorage, threadprint());
    root = mountPage('#r=rt');
    await submit(root, 'KEY-2');
    expect(root.textContent).toContain('Unlocked. You can close this tab and export from Threadprint.');
    expect(root.textContent).toContain('Threadprint also shows it again next to Export PDF.');
    expect(root.textContent).not.toContain('Annexure');
  });

  it('names both products for an unknown request id, since nothing says which one sent the visitor', () => {
    writeRequest(localStorage, annexure());
    for (const hash of ['', '#r=stale']) {
      const text = mountPage(hash).textContent!;
      expect(text).toContain('Open this page from “I have a key” in Threadprint or Annexure.');
    }
    localStorage.clear();
    writeRequest(localStorage, threadprint());
    expect(mountPage('#r=stale').textContent).toContain('Threadprint or Annexure');
  });

  it('does not name a product when storage is unavailable, because no request could be read', () => {
    document.body.innerHTML = '<main id="unlock"></main>';
    start(document, { hash: '#r=ra', storage: null, fetch: okFetch(), host: HOST, now: () => 1 });
    const text = document.getElementById('unlock')!.textContent!;
    expect(text).toContain('This browser won’t let us remember the unlock');
    expect(text).not.toMatch(/Threadprint|Annexure/);
  });
});

describe('the shared storage contract', () => {
  // A Threadprint entry with a field this page has never heard of, a malformed entry, and one from a future product.
  const foreignThreadprint = { product: 'threadprint', conversation: '1029', key: 'TK', instance: 'lki_t', at: 5, future: { nested: [1, 2, 3] }, note: 'kept' };
  const garbage = 'not an object';
  const futureProduct = { product: 'tomorrow', blob: [1, { two: 2 }] };

  it('an Annexure activation leaves a Threadprint entry intact, field for field, and everything else too', async () => {
    localStorage.setItem(UNLOCKS_KEY, JSON.stringify([foreignThreadprint, garbage, futureProduct]));
    await runUnlock('KEY-1', annexure(), deps(okFetch()));
    const after = stored();
    expect(after).toHaveLength(4);
    expect(after[0]).toEqual(foreignThreadprint);
    expect(after[1]).toBe(garbage);
    expect(after[2]).toEqual(futureProduct);
    expect(after[3]).toEqual({ product: 'annexure', sketch: sketch(12), key: 'KEY-1', instance: 'lki_9', at: 42 });
  });

  it('a Threadprint activation leaves an Annexure entry intact, including fields the page does not know', async () => {
    const foreignAnnexure = { product: 'annexure', sketch: sketch(20), key: 'AK', instance: 'lki_a', at: 5, mergedAt: 99, extra: { a: null } };
    localStorage.setItem(UNLOCKS_KEY, JSON.stringify([foreignAnnexure, garbage]));
    await runUnlock('KEY-1', threadprint(), deps(okFetch()));
    const after = stored();
    expect(after[0]).toEqual(foreignAnnexure);
    expect(after[1]).toBe(garbage);
    expect(after[2]).toEqual({ product: 'threadprint', conversation: '1029', key: 'KEY-1', instance: 'lki_9', at: 42 });
  });

  it('moving an unlock removes only the entry of the product being unlocked', async () => {
    // The same key and instance on both products is unrealistic, but it is the case where a careless filter
    // would take the other product's entry with it.
    const other = { product: 'threadprint', conversation: '9', key: 'KEY-1', instance: 'lki_old', at: 1, extra: true };
    localStorage.setItem(UNLOCKS_KEY, JSON.stringify([other]));
    const f = fakeFetch({ '/licenses/deactivate': [200, {}], '/licenses/activate': [200, { id: 'lki_new' }] });
    await runUnlock('KEY-1.lki_old', annexure(), deps(f));
    expect(stored()[0]).toEqual(other);
  });

  // The writer replaces a value it cannot understand with a fresh array holding only the new unlock. That loses whatever
  // the other value was, so it is pinned here rather than inferred: nothing else can be done with a value no one can parse.
  it.each([
    ['nothing stored', null],
    ['unparseable JSON', '{not json'],
    ['an object that is not an array', '{"not":"an array"}'],
    ['a bare string', '"text"'],
  ])('starts a fresh array of one entry when the stored value is %s', async (_name, value) => {
    if (value !== null) localStorage.setItem(UNLOCKS_KEY, value);
    expect(await runUnlock('KEY-1', annexure(), deps(okFetch()))).toEqual({ kind: 'unlocked', code: 'KEY-1.lki_9' });
    expect(stored()).toEqual([{ product: 'annexure', sketch: sketch(12), key: 'KEY-1', instance: 'lki_9', at: 42 }]);
  });
});
