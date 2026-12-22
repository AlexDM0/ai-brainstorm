import { expect, test } from 'bun:test';
import { type Board, type Idea, type IdeaPlace, emptyBoard } from '../../../shared/board.ts';
import { PossibilityUtil } from './PossibilityUtil.ts';

/** Only the ideas in the row count for its room and its order; ideas elsewhere keep the rank they had in it. */

function boardWith(...ideas: { place: IdeaPlace; rank?: number }[]): Board {
  const filled = ideas.map(({ place, rank }, index): Idea => ({
    id: `idea-${index}`, label: `Idea ${index}`, author: 'claude', place, rank, pinned: false, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 1,
  }));

  return { ...emptyBoard('Example topic'), ideas: filled };
}

test('the next rank follows the highest in the row', () => {
  expect(PossibilityUtil.nextRank(boardWith())).toBe(1);
  expect(PossibilityUtil.nextRank(boardWith({ place: 'arrived', rank: 4 }, { place: 'arrived' }, { place: 'parked', rank: 9 }))).toBe(5);
});

test('there is room up to ten ideas in the row', () => {
  const nine = Array.from({ length: 9 }, () => ({ place: 'arrived' }) as const);

  expect(() => PossibilityUtil.requireRoom(boardWith(...nine, { place: 'board' }, { place: 'parked' }))).not.toThrow();
  expect(() => PossibilityUtil.requireRoom(boardWith(...nine, { place: 'arrived' }))).toThrow('holds 10');
});

test('the row is in the order of the ranks', () => {
  const board = boardWith({ place: 'arrived', rank: 3 }, { place: 'parked', rank: 1 }, { place: 'arrived', rank: 2 });

  expect(PossibilityUtil.inOrder(board).map(({ id }) => id)).toEqual(['idea-2', 'idea-0']);
});
