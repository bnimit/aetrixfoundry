// The paint-time theme hint. Plain JS in `public/`, copied verbatim and loaded BLOCKING from the head, because its
// whole job is to run before the first paint. `page.ts` arrives from a module script, which is deferred, so without
// this the page would paint in the studio's clothes and then change into the product's in front of the visitor.
//
// It is a HINT, not a second source of truth. It only reads, and it honours a request exactly as narrowly as the page
// does — the id in the link must match the stored request, and the product must be one this page knows — so it can
// never dress the page for a product the page then refuses to serve. `page.ts` sets the same attribute again from the
// validated request, which is what decides it; if anything here is off, or storage is unavailable, it does nothing
// and the studio's clothes stand. Nothing here deletes or repairs a request: `clearStaleRequest`, which does, runs
// once, in `start`, where the page's own tests cover it.
//
// The key and the product names are the same strings `unlocks.ts` and `products.ts` carry, which
// `tests/unlockTheme.test.ts` checks so the two cannot drift apart silently.
(function () {
  try {
    var id = new URLSearchParams(location.hash.replace(/^#/, '')).get('r');
    if (!id) return;
    var raw = localStorage.getItem('aetrix.unlockRequest.v1');
    if (!raw) return;
    var req = JSON.parse(raw);
    if (!req || req.id !== id) return;
    if (req.product === 'threadprint' || req.product === 'annexure') {
      document.documentElement.setAttribute('data-product', req.product);
    }
  } catch (e) {
    // Private browsing, blocked site data, or an unreadable record. The page says so itself, in words, once it runs.
  }
})();
