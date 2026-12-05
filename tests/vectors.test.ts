// The match rule, against the vectors shared byte for byte with the aetrixfoundry unlock page (test-vectors/sketch.json,
// written by scripts/make-vectors.mjs). That page reimplements the rule; these tests and their twin there fail whichever
// side drifts. No chat parser is needed anywhere: the vectors hold sketches, not chats.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MIN_SHARED, SKETCH_SIZE, THRESHOLD, mergeSketches, sameChat, type Sketch } from '../unlock-src/sketch';

interface Vectors {
  rule: { sketchSize: number; minShared: number; threshold: number };
  sketches: Record<string, Sketch>;
  match: { name: string; a: string; b: string; same: boolean }[];
  merge: { name: string; a: string; b: string; merged: string }[];
  chain: { start: string; steps: { fresh: string; same: boolean; merged: string }[] };
}
const v: Vectors = JSON.parse(readFileSync('test-vectors/sketch.json', 'utf8'));
const s = (name: string): Sketch => {
  const found = v.sketches[name];
  if (!found) throw new Error(`vector names a sketch that is not in the file: ${name}`);
  return found;
};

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
