// The chat-identity rule for Annexure, reimplemented from Annexure's src/core/sketch.ts. It is a copy, not an import:
// this repository has no access to that one. The two are kept honest by test-vectors/sketch.json, which both repositories
// hold byte for byte and both test against (tests/vectors.test.ts). Change the rule in one place and the other's suite fails.
//
// A sketch is the 512 numerically smallest message fingerprints of a chat, sorted ascending, as fixed-width lowercase
// hex, so plain string comparison orders them numerically. This page never makes one; it only compares them.
export type Sketch = string[];

export const SKETCH_SIZE = 512;
/** Fewer shared fingerprints than this is coincidence or a chat too short to recognise, not a match. */
export const MIN_SHARED = 8;
/** The share of either side's in-range fingerprints that must be shared. */
export const THRESHOLD = 0.1;

/**
 * The shortest sketch that can ever be recognised again. The range restriction below keeps fingerprints strictly below
 * `t`, so it always drops at least the largest one: a sketch of MIN_SHARED entries leaves MIN_SHARED - 1 and cannot match
 * anything, itself included. Nine is the first workable length.
 */
export const MIN_SKETCH = MIN_SHARED + 1;

/** Sorted, deduped, and cut to the `SKETCH_SIZE` smallest. */
const lowest = (fingerprints: Iterable<string>): Sketch => [...new Set(fingerprints)].sort().slice(0, SKETCH_SIZE);

/**
 * Whether two sketches are of the same chat. Both are restricted to fingerprints strictly below `t`, the smaller of the
 * two maxima: the range both are known to cover completely, within which a chat that grew scores the same as one that
 * did not. The fingerprint equal to `t` is dropped (`<`, not `<=`).
 */
export function sameChat(a: Sketch, b: Sketch): boolean {
  if (a.length === 0 || b.length === 0) return false;
  const t = a[a.length - 1] < b[b.length - 1] ? a[a.length - 1] : b[b.length - 1];
  const ra = a.filter((f) => f < t);
  const rb = b.filter((f) => f < t);
  const inB = new Set(rb);
  const shared = ra.filter((f) => inB.has(f)).length;
  if (shared < MIN_SHARED) return false;
  return Math.max(shared / ra.length, shared / rb.length) > THRESHOLD;
}

/**
 * Fold a fresh export into a stored sketch after a match. The unlock page never does this: Annexure refreshes its own
 * entries. It is here so the shared vectors can check that the two repositories merge identically.
 */
export function mergeSketches(a: Sketch, b: Sketch): Sketch {
  return lowest([...a, ...b]);
}
