import { PRODUCTS, type ProductDef } from './products';
import { isUnlocked, readRequest } from './unlocks';
import { h } from './dom';
import { runUnlock, type Outcome } from './flow';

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
 * `p` is the product being unlocked, when the page knows which that is (it does once a request has been read). Both its
 * name and its noun for one unlock come from it: Threadprint sells a "conversation", Annexure a "chat", and this page
 * serves both, so no message below may hardcode either word.
 */
function message(o: Outcome, p?: ProductDef): HTMLElement {
  const product = p?.name ?? '';
  const unit = p?.unit ?? '';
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
    case 'no-storage':
      return h('div', { class: 'note warn' }, h('p', {}, 'This browser won’t let us remember the unlock (private browsing or blocked site data). Open the app in a normal window and try again.'));
    case 'no-request':
      // The one case with no product to ask: there is no pending request, so the page cannot know whose noun to use and
      // names both products' own words rather than inventing a third.
      return h('div', { class: 'note' }, h('p', {}, 'Open this page from the Unlock button in Threadprint or Annexure.'), h('p', {}, 'It tells this page which conversation or chat to unlock. Nothing about it is sent anywhere.'));
  }
}

/** Renders the unlock page into #unlock. */
export function start(doc: Document, deps: PageDeps): void {
  const root = doc.getElementById('unlock')!;
  const id = new URLSearchParams(deps.hash.replace(/^#/, '')).get('r') ?? '';
  if (!deps.storage) return void root.replaceChildren(message({ kind: 'no-storage' }));
  const req = id ? readRequest(deps.storage, id, deps.now()) : null;
  if (!req) return void root.replaceChildren(message({ kind: 'no-request' }));
  const product = PRODUCTS[req.product];
  const brand = doc.querySelector('header span');
  if (brand) brand.textContent = product.name;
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
    h('p', { class: 'fine' }, `This page sends Dodo Payments only your licence key. Your ${product.unit} stays in the other tab and never leaves your computer.`),
  );
}
