import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  REQUEST_KEY, UNLOCKS_KEY, addUnlock, clearRequest, clearStaleRequest, conversationId, isUnlocked, randomId, readRequest, readUnlocks, safeStorage, writeRequest,
  type UnlockRequest,
} from '../unlock-src/unlocks';

const tp = (conversation: string): UnlockRequest => ({ id: 'x', product: 'threadprint', conversation, title: 'T', at: 1 });

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('conversationId', () => {
  it('identifies a conversation by its numeric thread id', () => {
    expect(conversationId('your_instagram_activity/messages/inbox/jordanlee_1029517258446062')).toBe('1029517258446062');
    expect(conversationId('messages/message_requests/jane.d_1029517258446062')).toBe('1029517258446062');
  });
  it('falls back to the folder name when there is no numeric id', () =>
    expect(conversationId('messages/inbox/somechat')).toBe('somechat'));
});

describe('unlocks', () => {
  it('reads only well-formed unlocks for the product', () => {
    localStorage.setItem(UNLOCKS_KEY, JSON.stringify([
      { product: 'threadprint', conversation: '1', key: 'K', instance: 'lki_1', at: 1 },
      { product: 'annexure', conversation: '2', key: 'K2', instance: 'lki_2', at: 1 },
      { product: 'threadprint', conversation: 3 },
      'junk',
    ]));
    expect(readUnlocks(localStorage, 'threadprint').map((u) => ('conversation' in u ? u.conversation : null))).toEqual(['1']);
  });

  it('treats unparseable or missing storage as nothing unlocked', () => {
    localStorage.setItem(UNLOCKS_KEY, '{not json');
    expect(isUnlocked(localStorage, tp('1'))).toBe(false);
    expect(isUnlocked(null, tp('1'))).toBe(false);
  });

  it('replaces an existing unlock for the same conversation and keeps other products', () => {
    localStorage.setItem(UNLOCKS_KEY, JSON.stringify([{ product: 'annexure', conversation: '1', key: 'A', instance: 'lki_a', at: 1 }]));
    addUnlock(localStorage, { product: 'threadprint', conversation: '1', key: 'K', instance: 'lki_1', at: 1 });
    addUnlock(localStorage, { product: 'threadprint', conversation: '1', key: 'K', instance: 'lki_2', at: 2 });
    expect(readUnlocks(localStorage, 'threadprint')).toEqual([{ product: 'threadprint', conversation: '1', key: 'K', instance: 'lki_2', at: 2 }]);
    expect(JSON.parse(localStorage.getItem(UNLOCKS_KEY)!)).toHaveLength(2);
    expect(isUnlocked(localStorage, tp('1'))).toBe(true);
  });
});

describe('shared storage', () => {
  it('keeps entries it cannot read when it writes', () => {
    const foreign = [{ product: 'annexure', conversation: '9', key: 'A', at: 1, signed: 'xyz' }, 'note'];
    localStorage.setItem(UNLOCKS_KEY, JSON.stringify(foreign));
    addUnlock(localStorage, { product: 'threadprint', conversation: '1', key: 'K', instance: 'lki_1', at: 1 });
    const all = JSON.parse(localStorage.getItem(UNLOCKS_KEY)!);
    expect(all).toHaveLength(3);
    expect(all.slice(0, 2)).toEqual(foreign);
  });
});

describe('unlock requests', () => {
  it('ignores a request more than an hour old, and clearStaleRequest removes it', () => {
    writeRequest(localStorage, { id: 'old', product: 'threadprint', conversation: '1', title: 'Jordan Lee', at: 0 });
    expect(readRequest(localStorage, 'old', 60 * 60 * 1000 + 1)).toBeNull();
    expect(readRequest(localStorage, 'old', 60 * 60 * 1000)).not.toBeNull();
    clearStaleRequest(localStorage, 60 * 60 * 1000 + 1);
    expect(localStorage.getItem(REQUEST_KEY)).toBeNull();
  });

  const req: UnlockRequest = { id: 'abc123', product: 'threadprint', conversation: '1', title: 'Jordan Lee', at: Date.now() };

  it('round-trips a request only under its own id', () => {
    writeRequest(localStorage, req);
    expect(readRequest(localStorage, 'abc123')).toEqual(req);
    expect(readRequest(localStorage, 'other')).toBeNull();
    expect(readRequest(null, 'abc123')).toBeNull();
    clearRequest(localStorage);
    expect(localStorage.getItem(REQUEST_KEY)).toBeNull();
  });
});

describe('helpers', () => {
  it('returns null storage when localStorage throws', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(safeStorage()).toBeNull();
  });
  it('makes random ids of the requested length from [a-z0-9]', () => {
    expect(randomId(8)).toMatch(/^[a-z0-9]{8}$/);
    expect(randomId(12)).not.toBe(randomId(12));
  });
});
