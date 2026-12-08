import { PRODUCTS, type ProductDef } from './products';
import { clearStaleRequest, isUnlocked, readRequest } from './unlocks';
import { h } from './dom';
import { runUnlock, type ProductlessOutcome, type UnlockOutcome } from './flow';

const SUPPORT = 'dev@aetrixfoundry.com';

export interface PageDeps {
  /** location.hash, carrying only a random request id: "#r=<id>". */
  hash: string;
  storage: Storage | null;
  fetch: typeof fetch;
  host: string;
  now: () => number;
}

const support = () => h('a', { href: `mailto:${SUPPORT}` }, SUPPORT);

/**
 * Every message that names the product, or its noun for one unlock. `p` is REQUIRED: Threadprint sells a
 * "conversation" and Annexure a "chat", this page serves both, and a forgotten argument used to fall back to an empty
 * string and render "This  is already unlocked in this browser" — which is how the `already` message spent a while
 * showing Annexure's customers Threadprint's word. The two outcomes that genuinely have no product go to `notice`.
 */
function message(o: UnlockOutcome, p: ProductDef): HTMLElement {
  const product = p.name;
  const unit = p.unit;
  switch (o.kind) {
    case 'unlocked': {
      const code = h('output', {}, o.code);
      const copy = h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => navigator.clipboard?.writeText(o.code).then(() => (copy.textContent = 'Copied'), () => {}) }, 'Copy');
      return h('div', { class: 'note ok' },
        h('p', {}, h('b', {}, `Unlocked. You can close this tab and export from ${product}.`)),
        h('p', {}, `This is your unlock code. Save it somewhere safe, for example in an email to yourself. It moves the unlock to another computer, or back to this one if the browser ever forgets it. ${product} also shows it again next to Export PDF.`),
        h('div', { class: 'code' }, code, copy));
    }
    case 'already':
      return h('div', { class: 'note ok' }, h('p', {}, `This ${unit} is already unlocked in this browser. You can close this tab.`));
    case 'limit':
      // Both products sell a five-pack, so this sentence is right for either one; only the noun in it moves.
      return h('div', { class: 'note warn' }, h('p', {}, `This key has already unlocked a ${unit}. If it was this one on another computer, paste the unlock code you were shown then. A pack key unlocks up to 5 ${unit}s. Lost your code? Write to `, support(), '.'));
    case 'invalid':
      return h('div', { class: 'note warn' }, h('p', {}, 'This key isn’t valid. Check it against the email from Dodo. Still stuck? Write to ', support(), '.'));
    case 'network':
      return h('div', { class: 'note warn' }, h('p', {}, 'Couldn’t reach the payment service. Check your connection and try again.'));
    case 'too-short':
      return h('div', { class: 'note warn' }, h('p', {}, `This ${unit} is too short to unlock. ${product} recognises a ${unit} again by what it contains, and there isn’t enough here for that to work, so an unlock could never be found again. Your key hasn’t been used. Questions? Write to `, support(), '.'));
  }
}

/**
 * The two notices shown before any product is known. Neither may use a product's noun, because the page cannot tell
 * whose it is; `no-request` names both products' own words rather than inventing a third.
 *
 * "I have a key" is the button, in both products, that writes the request this page reads and then opens this page:
 * Threadprint's src/ui/unlockDialog.ts and Annexure's src/ui/Unlock.tsx. There is no control called "Unlock" in
 * either, which is what this said until 2026-12-05 — it sent the reader looking for something that is not there.
 */
function notice(kind: ProductlessOutcome['kind']): HTMLElement {
  return kind === 'no-storage'
    ? h('div', { class: 'note warn' }, h('p', {}, 'This browser won’t let us remember the unlock (private browsing or blocked site data). Open the app in a normal window and try again.'))
    : h('div', { class: 'note' }, h('p', {}, 'Open this page from “I have a key” in Threadprint or Annexure.'), h('p', {}, 'It tells this page which conversation or chat to unlock. Nothing about it is sent anywhere.'));
}

/** Renders the unlock page into #unlock. */
export function start(doc: Document, deps: PageDeps): void {
  const root = doc.getElementById('unlock')!;
  const id = new URLSearchParams(deps.hash.replace(/^#/, '')).get('r') ?? '';
  if (!deps.storage) return void root.replaceChildren(notice('no-storage'));
  // Before anything else is read: an abandoned request holds a person's name, and for Annexure the chat's sketch, and
  // nothing else in either product ever deleted it. This is in `start`, not in main.ts, so it is covered by the page's
  // own tests and so a second entry point cannot forget it. A live request is untouched — only an unreadable or
  // expired one goes — so a flow running in another tab is safe.
  clearStaleRequest(deps.storage, deps.now());
  const req = id ? readRequest(deps.storage, id, deps.now()) : null;
  if (!req) return void root.replaceChildren(notice('no-request'));
  const product = PRODUCTS[req.product];
  // The name, and with it the clothes. `theme.js` has usually set the attribute already, before the first paint; this
  // is the one that decides, because it runs on the request this page has actually validated and accepted. Until here
  // the page wears the studio's own, which is the truth: it did not yet know whose page it was.
  doc.documentElement.setAttribute('data-product', req.product);
  const brand = doc.querySelector('header span');
  if (brand) brand.textContent = product.name;
  const mark = `mark-${req.product}.svg`;
  const glyph = doc.querySelector('header img');
  if (glyph) glyph.setAttribute('src', mark);
  const favicon = doc.querySelector('link[rel=icon]');
  if (favicon) favicon.setAttribute('href', mark);
  const what = h('p', { class: 'what' }, `Unlocking: ${req.title} in ${product.name}`);
  if (isUnlocked(deps.storage, req)) return void root.replaceChildren(what, message({ kind: 'already' }, product));
  if (!product.usable(req)) return void root.replaceChildren(what, message({ kind: 'too-short' }, product));
  const storage = deps.storage;

  const status = h('div', { class: 'status', 'aria-live': 'polite' });
  const input = h('input', { class: 'input', id: 'key', name: 'key', autocomplete: 'off', spellcheck: false, required: true, placeholder: 'XXXX-XXXX-XXXX-XXXX' });
  const submit = h('button', { class: 'btn', type: 'submit' }, 'Unlock');
  const form = h('form', { class: 'form' },
    h('label', { for: 'key' }, 'Licence key, or the unlock code from another computer'),
    h('div', { class: 'row' }, input, submit));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    status.replaceChildren(h('p', { class: 'muted' }, 'Checking with Dodo Payments…'));
    const out = await runUnlock(input.value, req, { storage, fetch: deps.fetch, host: deps.host, now: deps.now });
    status.replaceChildren(message(out, product));
    submit.disabled = false;
    if (out.kind === 'unlocked' || out.kind === 'already') form.remove();
  });

  root.replaceChildren(
    what,
    form,
    status,
    // What this page actually sends, as flow.ts sends it: the key, a random label for the activation
    // (`${req.product}-<8 characters>`), and on a move the earlier activation's id. It said "only your licence key"
    // until 2026-12-05, which was false on the one page where the claim is load-bearing, and contradicted the privacy
    // policy, which has described the label since Annexure shipped. Nothing personal is in the label; the sentence was
    // wrong, not the behaviour.
    h('p', { class: 'fine' }, `This page sends Dodo Payments your licence key and a random label for the activation, so that the unlock can be moved to another computer later; moving one also sends the id of the earlier activation. Nothing about your ${product.unit} is sent — it stays in the other tab and never leaves your computer.`),
  );
}
