import { describe, expect, test } from 'bun:test';
import { modelAt } from './ModelAt.ts';
import { parseSketch } from './ParseSketch.ts';

/** Models that share a line are told apart by the place on it. */

const { models } = parseSketch('interface A { b: B } interface B {\n  a: A\n}  // end');

describe('modelAt', () => {
  test.each<[number, number, string | null]>([[0, 0, 'A'], [0, 19, 'A'], [0, 20, null], [0, 21, 'B'], [1, 0, 'B'], [2, 0, 'B'], [2, 1, null], [3, 0, null]])('finds what is at line %d, place %d', (line, start, name) => {
    expect(modelAt(models, line, start)?.name ?? null).toBe(name);
  });
});
