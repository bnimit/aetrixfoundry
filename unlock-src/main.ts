import { safeStorage } from './unlocks';
import { start } from './page';

declare const __DODO_HOST__: string;

start(document, {
  hash: location.hash,
  storage: safeStorage(),
  fetch: window.fetch.bind(window),
  host: __DODO_HOST__,
  now: Date.now,
});
