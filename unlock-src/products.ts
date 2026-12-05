// What the unlock page knows about each product that sends visitors to it: its name, how to recognise its own entries
// in the shared `aetrix.unlocks.v1` array, and when an entry is "this conversation". Adding a product is adding a row.
import { MIN_SKETCH, sameChat } from './sketch';

export type Product = 'threadprint' | 'annexure';

/** Threadprint's entry: bound to a conversation id. */
export interface ThreadprintUnlock {
  product: 'threadprint';
  /** The conversation's own id; stays in this browser, never sent anywhere. */
  conversation: string;
  key: string;
  /** Dodo's licence-key instance id, needed to move the unlock to another computer. */
  instance: string;
  at: number;
}

/** Annexure's entry: bound to a chat by its sketch, because a WhatsApp export carries no id. */
export interface AnnexureUnlock {
  product: 'annexure';
  sketch: string[];
  key: string;
  instance: string;
  at: number;
}

export type Unlock = ThreadprintUnlock | AnnexureUnlock;

export interface ThreadprintRequest {
  id: string;
  product: 'threadprint';
  conversation: string;
  /** For display on the unlock page only. */
  title: string;
  at: number;
}

export interface AnnexureRequest {
  id: string;
  product: 'annexure';
  sketch: string[];
  /** For display on the unlock page only. */
  title: string;
  at: number;
}

export type UnlockRequest = ThreadprintRequest | AnnexureRequest;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((f) => typeof f === 'string');
const hasLicence = (u: Record<string, unknown>) => typeof u.key === 'string' && typeof u.instance === 'string' && typeof u.at === 'number';

export interface ProductDef {
  /** As shown to the customer. */
  name: string;
  /**
   * The noun for the thing one unlock covers, as that product's own customers would say it: Instagram's word is
   * "conversation", WhatsApp's is "chat". Display only — `conversation` below is a stored field name and a different
   * thing entirely. Pluralised by adding "s", which both of these allow.
   */
  unit: string;
  /** Whether a stored value is a well-formed entry of this product. Anything else is left alone, never rebuilt. */
  isEntry(v: unknown): v is Unlock;
  /** Whether a stored request's product-specific field is well-formed. */
  isRequest(v: Record<string, unknown>): boolean;
  /** Whether a stored entry is for the conversation that a request, or another entry, names. */
  matches(entry: Unlock, who: UnlockRequest | Unlock): boolean;
  /** Whether an unlock for this request could ever be recognised again. Spending an activation on one that could not would be unfair. */
  usable(req: UnlockRequest): boolean;
}

const threadprint: ProductDef = {
  name: 'Threadprint',
  unit: 'conversation',
  isEntry: (v): v is ThreadprintUnlock => isRecord(v) && v.product === 'threadprint' && typeof v.conversation === 'string' && hasLicence(v),
  isRequest: (v) => typeof v.conversation === 'string',
  // String equality, exactly as it has always been.
  matches: (entry, who) => entry.product === 'threadprint' && who.product === 'threadprint' && entry.conversation === who.conversation,
  usable: () => true,
};

const annexure: ProductDef = {
  name: 'Annexure',
  unit: 'chat',
  isEntry: (v): v is AnnexureUnlock => isRecord(v) && v.product === 'annexure' && isStrings(v.sketch) && hasLicence(v),
  isRequest: (v) => isStrings(v.sketch),
  matches: (entry, who) => entry.product === 'annexure' && who.product === 'annexure' && sameChat(entry.sketch, who.sketch),
  usable: (req) => req.product === 'annexure' && req.sketch.length >= MIN_SKETCH,
};

export const PRODUCTS: Record<Product, ProductDef> = { threadprint, annexure };

export const isProduct = (v: unknown): v is Product => typeof v === 'string' && Object.hasOwn(PRODUCTS, v);
