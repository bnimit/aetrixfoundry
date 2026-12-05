// The unlock itself: the only code anywhere in the product that talks to the network, and it sends Dodo nothing but
// the licence key, a random instance label and, when moving an unlock, the old instance id. Pure: every dependency is
// passed in, so it is tested without a browser or Dodo.
import { PRODUCTS } from './products';
import { addUnlock, clearRequest, isUnlocked, randomId, removeUnlock, type Unlock, type UnlockRequest } from './unlocks';

/**
 * The two outcomes the page reaches before it knows which product is asking, so neither may be rendered with a
 * product's own noun. `runUnlock` never returns either: by the time it is called, a request has been read.
 */
export type ProductlessOutcome = { kind: 'no-request' } | { kind: 'no-storage' };

/** What an unlock attempt itself can come to. Every one of these is rendered with the product that asked. */
export type UnlockOutcome =
  | { kind: 'already' }
  | { kind: 'too-short' }
  | { kind: 'unlocked'; code: string }
  | { kind: 'limit' }
  | { kind: 'invalid' }
  | { kind: 'network' };

export type Outcome = ProductlessOutcome | UnlockOutcome;

export interface Deps {
  storage: Storage;
  fetch: typeof fetch;
  /** https://live.dodopayments.com or https://test.dodopayments.com */
  host: string;
  now: () => number;
}

class Network extends Error {}

async function post(deps: Deps, path: string, body: Record<string, string>): Promise<Response> {
  try {
    return await deps.fetch(`${deps.host}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Network();
  }
}

/**
 * Unlocks the requested conversation with a licence key, or moves an unlock here with an unlock code ("<key>.<instance>").
 */
export async function runUnlock(input: string, req: UnlockRequest, deps: Deps): Promise<UnlockOutcome> {
  if (isUnlocked(deps.storage, req)) return { kind: 'already' };
  // An unlock that could never be recognised again would spend an activation and leave the key bound to nothing.
  if (!PRODUCTS[req.product].usable(req)) return { kind: 'too-short' };
  const text = input.trim();
  const dot = text.indexOf('.');
  const key = (dot === -1 ? text : text.slice(0, dot)).trim();
  const oldInstance = dot === -1 ? '' : text.slice(dot + 1).trim();
  if (!key) return { kind: 'invalid' };
  try {
    // Moving: free the old computer's activation first. If it is already gone, carry on and activate.
    if (oldInstance) {
      await post(deps, '/licenses/deactivate', { license_key: key, license_key_instance_id: oldInstance });
      // If that instance unlocked a conversation in this browser, it no longer does: one key, one conversation.
      removeUnlock(deps.storage, req.product, key, oldInstance);
    }
    const res = await post(deps, '/licenses/activate', { license_key: key, name: `${req.product}-${randomId(8)}` });
    if (res.status === 422) return { kind: 'limit' };
    if (res.status >= 500) return { kind: 'network' };
    if (!res.ok) return { kind: 'invalid' };
    const instance = (await res.json().catch(() => null) as { id?: unknown } | null)?.id;
    if (typeof instance !== 'string') return { kind: 'network' };
    const licence = { key, instance, at: deps.now() };
    const entry: Unlock = req.product === 'annexure'
      ? { product: 'annexure', sketch: req.sketch, ...licence }
      : { product: 'threadprint', conversation: req.conversation, ...licence };
    addUnlock(deps.storage, entry);
    clearRequest(deps.storage);
    return { kind: 'unlocked', code: `${key}.${instance}` };
  } catch (e) {
    if (e instanceof Network) return { kind: 'network' };
    throw e;
  }
}
