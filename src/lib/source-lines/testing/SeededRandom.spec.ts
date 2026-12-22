import { expect, test } from 'bun:test';
import { createSeededRandom } from './SeededRandom.ts';

/** A failing random round must come back on the next run, and every number must stay below its limit. */

test('gives the same numbers for the same seed, all below the limit', () => {
  const first = createSeededRandom(7);
  const second = createSeededRandom(7);
  const numbers = Array.from({ length: 100 }, () => first(5));

  expect(numbers).toEqual(Array.from({ length: 100 }, () => second(5)));
  expect(new Set(numbers)).toEqual(new Set([0, 1, 2, 3, 4]));
});
