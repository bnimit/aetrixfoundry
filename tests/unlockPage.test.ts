import { beforeEach, describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { addUnlock, writeRequest } from '../unlock-src/unlocks';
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

describe('unlock page', () => {
  it('asks to start from the product’s own Unlock button when the request id is missing or stale', () => {
    expect(mountPage('').textContent).toContain('Open this page from the Unlock button in Threadprint or Annexure.');
    writeRequest(localStorage, { id: 'aaa', product: 'threadprint', conversation: '1', title: 'Jordan Lee', at: 1 });
    expect(mountPage('#r=bbb').textContent).toContain('Open this page from the Unlock button in Threadprint or Annexure.');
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
