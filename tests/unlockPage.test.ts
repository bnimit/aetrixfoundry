import { beforeEach, describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { REQUEST_KEY, REQUEST_TTL_MS, addUnlock, writeRequest } from '../unlock-src/unlocks';
import { unlockCsp } from '../unlock-src/csp';
import { start } from '../unlock-src/page';

const HOST = 'https://test.dodopayments.com';
const okFetch = (async () => new Response(JSON.stringify({ id: 'lki_9' }), { status: 200 })) as unknown as typeof fetch;

const mountPage = (hash: string, storage: Storage | null = localStorage, f: typeof fetch = okFetch) => {
  document.body.innerHTML = '<main id="unlock"></main>';
  start(document, { hash, storage, fetch: f, host: HOST, now: () => 1 });
  return document.getElementById('unlock')!;
};
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => localStorage.clear());

describe('unlock page policy', () => {
  it('allows connections only to Dodo, and the test host only in test builds', () => {
    const live = unlockCsp('live');
    expect(live).toBe("default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src https://live.dodopayments.com; img-src 'self'; base-uri 'none'; form-action 'none'");
    expect(unlockCsp('test')).toContain('connect-src https://live.dodopayments.com https://test.dodopayments.com;');
  });
  it('is injected into the page by its build', () =>
    expect(readFileSync('vite.config.ts', 'utf8')).toMatch(/unlockCsp\(/));
});

/**
 * An abandoned request is the most sensitive thing either product writes: `title` is the export's or conversation's
 * name, usually a real person's, and Annexure's carries the chat's whole sketch. `clearRequest` runs only after a
 * successful unlock, and `readRequest` merely declines to HONOUR a stale record — it does not delete it. So until this
 * was wired up, a customer who clicked "I have a key" and walked away left both behind indefinitely. The function
 * existed for exactly this and nothing in shipped code called it.
 */
describe('an abandoned request', () => {
  const mountAt = (now: number) => {
    document.body.innerHTML = '<main id="unlock"></main>';
    start(document, { hash: '', storage: localStorage, fetch: okFetch, host: HOST, now: () => now });
  };
  const request = (at: number) =>
    writeRequest(localStorage, { id: 'abandoned', product: 'threadprint', conversation: '1029', title: 'Jordan Lee', at });

  it('is deleted when the unlock page is opened after its hour is up', () => {
    request(1);
    mountAt(1 + REQUEST_TTL_MS + 1);
    expect(localStorage.getItem(REQUEST_KEY)).toBeNull();
  });

  it('is left exactly as it is while still live, so a flow running in another tab is not disturbed', () => {
    request(1);
    mountAt(1 + REQUEST_TTL_MS);
    expect(JSON.parse(localStorage.getItem(REQUEST_KEY)!)).toMatchObject({ id: 'abandoned', title: 'Jordan Lee' });
  });

  it('is deleted when it cannot be read at all, since it can never be honoured either', () => {
    localStorage.setItem(REQUEST_KEY, '{not json');
    mountAt(1);
    expect(localStorage.getItem(REQUEST_KEY)).toBeNull();
  });

  it('keeps its hour in step with Annexure’s own copy of the constant', () => {
    // Annexure's src/core/request.ts holds the same value and names this test. One record, two writers: if the two
    // disagree, one of them honours a request the other has already deleted.
    expect(REQUEST_TTL_MS).toBe(60 * 60 * 1000);
  });
});

describe('unlock page', () => {
  it('asks to start from the product’s own “I have a key” button when the request id is missing or stale', () => {
    expect(mountPage('').textContent).toContain('Open this page from “I have a key” in Threadprint or Annexure.');
    writeRequest(localStorage, { id: 'aaa', product: 'threadprint', conversation: '1', title: 'Jordan Lee', at: 1 });
    expect(mountPage('#r=bbb').textContent).toContain('Open this page from “I have a key” in Threadprint or Annexure.');
  });

  it('says the unlock cannot be saved when storage is unavailable', () =>
    expect(mountPage('#r=aaa', null).textContent).toContain('This browser won’t let us remember the unlock'));

  it('shows what is being unlocked, then the unlock code after a successful activation', async () => {
    writeRequest(localStorage, { id: 'aaa', product: 'threadprint', conversation: '1', title: 'Jordan Lee', at: 1 });
    const root = mountPage('#r=aaa');
    expect(root.textContent).toContain('Unlocking: Jordan Lee in Threadprint');
    const input = root.querySelector('input')!;
    input.value = 'KEY-1';
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(root.textContent).toContain('Unlocked. You can close this tab and export from Threadprint.');
    expect(root.querySelector('output')!.textContent).toBe('KEY-1.lki_9');
  });

  it('names the support address when a key is not valid', async () => {
    writeRequest(localStorage, { id: 'aaa', product: 'threadprint', conversation: '1', title: 'Jordan Lee', at: 1 });
    const bad = (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch;
    const root = mountPage('#r=aaa', localStorage, bad);
    root.querySelector('input')!.value = 'NOPE';
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(root.textContent).toContain('This key isn’t valid. Check it against the email from Dodo.');
    expect(root.querySelector('a[href="mailto:dev@aetrixfoundry.com"]')).not.toBeNull();
  });

  it('says a conversation is already unlocked before asking for a key', () => {
    writeRequest(localStorage, { id: 'aaa', product: 'threadprint', conversation: '1', title: 'Jordan Lee', at: 1 });
    addUnlock(localStorage, { product: 'threadprint', conversation: '1', key: 'K', instance: 'lki_1', at: 1 });
    const root = mountPage('#r=aaa');
    expect(root.textContent).toContain('This conversation is already unlocked in this browser.');
    expect(root.querySelector('form')).toBeNull();
  });

  it('tells people to save the code, and offers support when a key is used up', async () => {
    writeRequest(localStorage, { id: 'aaa', product: 'threadprint', conversation: '1', title: 'Jordan Lee', at: 1 });
    let root = mountPage('#r=aaa');
    root.querySelector('input')!.value = 'KEY-1';
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(root.textContent).toContain('Save it somewhere safe, for example in an email to yourself.');
    writeRequest(localStorage, { id: 'bbb', product: 'threadprint', conversation: '2', title: 'Alex Chen', at: 1 });
    const used = (async () => new Response('{}', { status: 422 })) as unknown as typeof fetch;
    root = mountPage('#r=bbb', localStorage, used);
    root.querySelector('input')!.value = 'KEY-1';
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(root.querySelector('a[href="mailto:dev@aetrixfoundry.com"]')).not.toBeNull();
  });
});
