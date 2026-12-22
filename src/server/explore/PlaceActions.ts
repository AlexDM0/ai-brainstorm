import { type Action, type IdeaPlace, placeTitles } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { PossibilityUtil } from './utils/PossibilityUtil.ts';

const IDEA_PLACES: IdeaPlace[] = ['board', 'arrived', 'outOfScope', 'parked'];

export type PlaceAction = Extract<Action, { type: 'move' | 'rankPossibilities' }>;

export function applyPlaceAction(transaction: BoardTransaction, action: PlaceAction): void {
  const { board, summaries } = transaction;

  switch (action.type) {
    case 'move': {
      if (!IDEA_PLACES.includes(action.to)) throw new BoardActionError(`Unknown place "${action.to}"`);
      const idea = transaction.touchedIdea(action.idea);
      const from = idea.place;

      if (action.to === 'arrived' && from !== 'arrived') {
        PossibilityUtil.requireRoom(board);
        idea.rank = PossibilityUtil.nextRank(board);
      }

      idea.place = action.to;

      if (action.to !== 'board') {
        idea.proposedCutReason = null;
        idea.pinned = false;
      }

      summaries.push(describeMove(idea.label, from, action.to));

      return;
    }

    case 'rankPossibilities': {
      const ordered = (action.ideas ?? []).map((reference) => transaction.touchedIdea(reference));

      ordered.forEach((idea, index) => {
        idea.rank = index + 1;
      });
      summaries.push(`ranked the possibilities: ${ordered.map((idea) => `"${idea.label}"`).join(', ')}`);

      return;
    }
  }
}

function describeMove(label: string, from: IdeaPlace, to: IdeaPlace): string {
  if (to === 'board' && from === 'arrived') return `pulled "${label}" into the board`;

  if (to === 'board') return `restored "${label}" to the board from ${placeTitles[from].toLowerCase()}`;

  return `moved "${label}" to ${placeTitles[to].toLowerCase()}`;
}
