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
      const first = new Set((action.ideas ?? []).map((reference) => transaction.idea(reference)));
      const outsider = [...first].find((idea) => idea.place !== 'arrived');

      if (outsider) throw new BoardActionError(`"${outsider.label}" is not in the possibilities row`);

      [...new Set([...first, ...PossibilityUtil.inOrder(board)])].forEach((idea, index) => {
        transaction.touch('idea', idea.id);
        idea.rank = index + 1;
      });
      summaries.push(`ranked the possibilities: ${[...first].map((idea) => `"${idea.label}"`).join(', ')}`);

      return;
    }
  }
}

function describeMove(label: string, from: IdeaPlace, to: IdeaPlace): string {
  if (to === 'board' && from === 'arrived') return `pulled "${label}" into the board`;

  if (to === 'board') return `restored "${label}" to the board from ${placeTitles[from].toLowerCase()}`;

  return `moved "${label}" to ${placeTitles[to].toLowerCase()}`;
}
