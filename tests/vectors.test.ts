// The match rule, against the vectors shared byte for byte with the aetrixfoundry unlock page (test-vectors/sketch.json,
// written by scripts/make-vectors.mjs). That page reimplements the rule; these tests and their twin there fail whichever
// side drifts. No chat parser is needed anywhere: the vectors hold sketches, not chats.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { MIN_SHARED, SKETCH_SIZE, THRESHOLD, mergeSketches, sameChat, type Sketch } from '../unlock-src/sketch';

interface Vectors {
  rule: { sketchSize: number; minShared: number; threshold: number };
  sketches: Record<string, Sketch>;
  match: { name: string; a: string; b: string; same: boolean }[];
  merge: { name: string; a: string; b: string; merged: string }[];
  chain: { start: string; steps: { fresh: string; same: boolean; merged: string }[] };
}
// CROSS-REPO COUPLING. This is the SHA-256 of test-vectors/sketch.json, and the same literal is pinned in the other
// repository's tests/vectors.test.ts (annexure <-> aetrixfoundry). Nothing else connects the two copies and neither repo has CI,
// so a regenerated file in one repo would otherwise leave both suites green while the rules diverge. If you change this
// constant you MUST change it in the other repo too, and copy the file across byte for byte.
const VECTORS_SHA256 = '8e4914f60633514c110fee13aea381d3119c5fc0c7fba31b7449d22721e2877c';

const bytes = readFileSync('test-vectors/sketch.json');
const v: Vectors = JSON.parse(bytes.toString('utf8'));
const s = (name: string): Sketch => {
  const found = v.sketches[name];
  if (!found) throw new Error(`vector names a sketch that is not in the file: ${name}`);
  return found;
};

it('is the file both repositories pin, byte for byte', () => {
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(VECTORS_SHA256);
});

it('has something to check in every section, so an emptied section cannot pass vacuously', () => {
  expect(v.merge.length).toBeGreaterThanOrEqual(3);
  expect(v.chain.steps.length).toBeGreaterThanOrEqual(8);
});

it('was written for the constants this rule uses', () => {
  expect(v.rule).toEqual({ sketchSize: SKETCH_SIZE, minShared: MIN_SHARED, threshold: THRESHOLD });
});

it('covers the boundaries the rule is most likely to drift on', () => {
  const names = v.match.map((c) => c.name);
  for (const n of ['eight-messages-itself', 'nine-messages-itself', 'synth-8-itself', 'synth-9-itself', 'threshold-10-of-100', 'threshold-11-of-100', 'min-shared-7', 'min-shared-8']) {
    expect(names).toContain(n);
  }
  expect(v.match.length).toBeGreaterThanOrEqual(30);
});

describe('match verdicts', () => {
  it.each(v.match.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(sameChat(s(c.a), s(c.b))).toBe(c.same);
  });
});

describe('merges', () => {
  it.each(v.merge.map((m) => [m.name, m] as const))('%s', (_name, m) => {
    expect(mergeSketches(s(m.a), s(m.b))).toEqual(s(m.merged));
  });
});

it('holds a sliding window when each match is merged back', () => {
  let stored = s(v.chain.start);
  for (const step of v.chain.steps) {
    expect(sameChat(stored, s(step.fresh))).toBe(step.same);
    stored = mergeSketches(stored, s(step.fresh));
    expect(stored).toEqual(s(step.merged));
  }
});
