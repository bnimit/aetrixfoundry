// The browser-storage contract shared by the Aetrix Foundry apps and the /unlock/ page, all on one origin.
// Nothing here touches the network: the app reads unlocks, the unlock page writes them after Dodo says yes.

import { PRODUCTS, isProduct, type Product, type Unlock, type UnlockRequest } from './products';

export type { AnnexureRequest, AnnexureUnlock, Product, ThreadprintRequest, ThreadprintUnlock, Unlock, UnlockRequest } from './products';

export const UNLOCKS_KEY = 'aetrix.unlocks.v1';
export const REQUEST_KEY = 'aetrix.unlockRequest.v1';

/**
 * A conversation's id is the numeric thread id at the end of its folder name ("jordanlee_1029…" → "1029…"). The text
 * before it follows the other person's username or the group's title, which can change between downloads.
 */
export function conversationId(threadId: string): string {
  const folder = threadId.split('/').filter(Boolean).pop() ?? threadId;
  return folder.match(/_(\d+)$/)?.[1] ?? folder;
}

/** localStorage, or null where the browser refuses it (private modes, blocked site data). */
export function safeStorage(): Storage | null {
  try {
    const s = window.localStorage;
    return s ?? null;
  } catch {
    return null;
  }
}

function readJson(storage: Storage | null, key: string): unknown {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Everything stored, including entries this version can't read: writers must keep those, whichever product they are for. */
function rawUnlocks(storage: Storage | null): unknown[] {
  const v = readJson(storage, UNLOCKS_KEY);
  return Array.isArray(v) ? v : [];
}

export function readUnlocks(storage: Storage | null, product: Product): Unlock[] {
  return rawUnlocks(storage).filter(PRODUCTS[product].isEntry);
}

/** Whether the requested conversation already holds an unlock, by that product's own rule for "the same conversation". */
export function isUnlocked(storage: Storage | null, req: UnlockRequest): boolean {
  return readUnlocks(storage, req.product).some((u) => PRODUCTS[req.product].matches(u, req));
}

/**
 * Stores an unlock, replacing any earlier one for the same conversation. Only the entries being replaced are removed;
 * every other element of the stored array, another product's or one this version cannot read, goes back exactly as it was
 * parsed, never rebuilt through a type, so fields this page has never heard of survive.
 */
export function addUnlock(storage: Storage, u: Unlock): void {
  const def = PRODUCTS[u.product];
  const rest = rawUnlocks(storage).filter((x) => !(def.isEntry(x) && def.matches(x, u)));
  storage.setItem(UNLOCKS_KEY, JSON.stringify([...rest, u]));
}

/** Drops this browser's unlock made by one licence-key instance (used when that instance is moved elsewhere). */
export function removeUnlock(storage: Storage, product: Product, key: string, instance: string): void {
  const def = PRODUCTS[product];
  const rest = rawUnlocks(storage).filter((x) => !(def.isEntry(x) && x.key === key && x.instance === instance));
  storage.setItem(UNLOCKS_KEY, JSON.stringify(rest));
}

export function writeRequest(storage: Storage, r: UnlockRequest): void {
  storage.setItem(REQUEST_KEY, JSON.stringify(r));
}

/**
 * A request names a conversation or chat (its title), so it is honoured for an hour at most.
 *
 * It is also KEPT for an hour at most, but only because `clearStaleRequest` is called on the unlock page's load path
 * and at Annexure's startup. Nothing about `readRequest` deletes anything: it declines to honour a stale record and
 * leaves it where it is. An earlier version of this comment claimed the record was "kept for an hour at most" while
 * `clearStaleRequest` had no caller outside the tests, so an abandoned request — a person's name, and Annexure's whole
 * sketch of the chat — survived indefinitely.
 *
 * Annexure's `src/core/request.ts` holds its own copy of this value, because that repository cannot import this one.
 * A test in each repository pins it and names the other.
 */
export const REQUEST_TTL_MS = 60 * 60 * 1000;

export function readRequest(storage: Storage | null, id: string, now = Date.now()): UnlockRequest | null {
  const r = readJson(storage, REQUEST_KEY) as Record<string, unknown> | null;
  const ok = !!r && typeof r === 'object' && r.id === id && isProduct(r.product) && PRODUCTS[r.product].isRequest(r)
    && typeof r.title === 'string' && typeof r.at === 'number';
  return ok && now - (r.at as number) <= REQUEST_TTL_MS ? (r as unknown as UnlockRequest) : null;
}

export function clearRequest(storage: Storage): void {
  storage.removeItem(REQUEST_KEY);
}

/** Removes an abandoned request (older than an hour, or unreadable) so a conversation's name doesn't linger. */
export function clearStaleRequest(storage: Storage | null, now = Date.now()): void {
  if (!storage || storage.getItem(REQUEST_KEY) === null) return;
  const r = readJson(storage, REQUEST_KEY) as UnlockRequest | null;
  if (!r || typeof r.at !== 'number' || now - r.at > REQUEST_TTL_MS) clearRequest(storage);
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
export function randomId(len: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}
