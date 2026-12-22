import { describe, expect, test } from 'bun:test';
import { possibilitiesInOrder, rankingAfterDrop } from './PossibilitiesRow.ts';
import { exampleBoard, exampleIdea } from './testing/ExampleBoard.ts';

/** The row shows the ranking and a drop changes it: a drop lands before the one it was dropped on, from either side. */

describe('possibilitiesInOrder', () => {
  test('takes the arrived ideas by rank', () => {
    const ideas = [exampleIdea('second', { place: 'arrived', rank: 2 }), exampleIdea('onBoard'), exampleIdea('first', { place: 'arrived', rank: 1 })];

    expect(possibilitiesInOrder(exampleBoard({ ideas })).map(({ id }) => id)).toEqual(['first', 'second']);
  });
});

describe('rankingAfterDrop', () => {
  test('puts the moved one before the target', () => {
    expect(rankingAfterDrop(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(rankingAfterDrop(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'a', 'c', 'd']);
  });
});
