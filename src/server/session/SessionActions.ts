import { type Action, PHASES, phaseTitles } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { requireText } from '../transaction/RequireText.ts';

export type SessionAction = Extract<Action, { type: 'setTopic' | 'setPhase' | 'endSession' }>;

export function applySessionAction(transaction: BoardTransaction, action: SessionAction): void {
  const { board, summaries } = transaction;

  switch (action.type) {
    case 'setTopic': {
      board.topic = requireText(action.topic, 'topic');
      summaries.push(`set the topic to "${board.topic}"`);

      return;
    }

    case 'setPhase': {
      if (!PHASES.includes(action.phase)) throw new BoardActionError(`Unknown phase "${action.phase}"`);
      board.phase = action.phase;
      summaries.push(`moved the session to ${phaseTitles[action.phase]}`);

      return;
    }

    case 'endSession': {
      board.ending = requireText(action.choice, 'choice');
      summaries.push(`ended the session: ${board.ending}`);

      return;
    }
  }
}
