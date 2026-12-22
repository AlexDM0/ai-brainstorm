import { describe, expect, test } from 'bun:test';
import { commonLines } from './CommonLines.ts';

/** Which lines count as unchanged; the pairing of repeated lines matters, since revertLines depends on it. */

describe('commonLines', () => {
  test('pairs the longest run of equal lines', () => {
    expect(commonLines(['a', 'b', 'c'], ['a', 'x', 'c'])).toEqual([[0, 0], [2, 2]]);
  });

  test('has no pairs when a side is empty', () => {
    expect(commonLines([], ['a'])).toEqual([]);
  });

  test('pairs a repeated line with the first of its kind', () => {
    expect(commonLines(['r', 'q', 'r'], ['z', 'r'])).toEqual([[0, 1]]);
  });
});
