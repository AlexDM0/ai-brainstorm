import { describe, expect, test } from 'bun:test';
import { HOSTILE_AUTHOR, HOSTILE_TEXT, hostileTextIsLive } from '../testing/HostileText.ts';
import { pillMarkup, possibilitiesInOrder, rankingAfterDrop } from './PossibilitiesRow.ts';
import { exampleBoard, exampleIdea } from './testing/ExampleBoard.ts';

/** The row shows the ranking and a drop changes it: a drop takes the place of the one it was dropped on, from either side. What it shows is stored text, which stays text. */

describe('pillMarkup', () => {
  test('escapes the author, the id and the label', () => {
    expect(hostileTextIsLive(pillMarkup(exampleIdea('idea', { author: HOSTILE_AUTHOR }), 1))).toBe(false);
    expect(hostileTextIsLive(pillMarkup(exampleIdea(HOSTILE_TEXT, { label: HOSTILE_TEXT }), 1))).toBe(false);
  });
});

describe('possibilitiesInOrder', () => {
  test('takes the arrived ideas by rank', () => {
    const ideas = [exampleIdea('second', { place: 'arrived', rank: 2 }), exampleIdea('onBoard'), exampleIdea('first', { place: 'arrived', rank: 1 })];

    expect(possibilitiesInOrder(exampleBoard({ ideas })).map(({ id }) => id)).toEqual(['first', 'second']);
  });
});

describe('rankingAfterDrop', () => {
  const ideaIds = ['a', 'b', 'c', 'd'];

  test('gives the moved one the place of the target, from either side', () => {
    expect(rankingAfterDrop(ideaIds, 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(rankingAfterDrop(ideaIds, 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
  });

  test('reaches the place of either neighbour, and the last', () => {
    expect(rankingAfterDrop(ideaIds, 'b', 'c')).toEqual(['a', 'c', 'b', 'd']);
    expect(rankingAfterDrop(ideaIds, 'b', 'a')).toEqual(['b', 'a', 'c', 'd']);
    expect(rankingAfterDrop(ideaIds, 'a', 'd')).toEqual(['b', 'c', 'd', 'a']);
  });

  test('changes nothing for one that left the row while it was dragged', () => {
    expect(rankingAfterDrop(ideaIds, 'gone', 'b')).toEqual(ideaIds);
  });
});
