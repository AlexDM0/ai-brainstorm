import { type Board, type Idea, possibilitiesLimit } from '../../../shared/board.ts';
import { BoardActionError } from '../../transaction/BoardActionError.ts';

function possibilitiesOf(board: Board): Idea[] {
  return board.ideas.filter((idea) => idea.place === 'arrived');
}

function requireRoom(board: Board): void {
  if (possibilitiesOf(board).length >= possibilitiesLimit) {
    throw new BoardActionError(`The possibilities row holds ${possibilitiesLimit}: pull one in or drop one before adding another`);
  }
}

function nextRank(board: Board): number {
  return Math.max(0, ...possibilitiesOf(board).map((idea) => idea.rank ?? 0)) + 1;
}

/** As the page shows the row. */
function inOrder(board: Board): Idea[] {
  return possibilitiesOf(board).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
}

/** The room and the order in the possibilities row. */
export const PossibilityUtil = { requireRoom, nextRank, inOrder } as const;
