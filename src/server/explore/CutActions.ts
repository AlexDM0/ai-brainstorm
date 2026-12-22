import type { Action } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { requireText } from '../transaction/RequireText.ts';

export type CutAction = Extract<Action, { type: 'proposeCut' | 'answerProposedCut' | 'setCutObjection' }>;

export function applyCutAction(transaction: BoardTransaction, action: CutAction): void {
  const { summaries } = transaction;

  switch (action.type) {
    case 'proposeCut': {
      const idea = transaction.touchedIdea(action.idea);
      idea.proposedCutReason = requireText(action.reason, 'reason');
      summaries.push(`proposed cutting "${idea.label}": ${idea.proposedCutReason}`);

      return;
    }

    case 'answerProposedCut': {
      const idea = transaction.touchedIdea(action.idea);

      if (!idea.proposedCutReason) throw new BoardActionError(`No cut is proposed for "${idea.label}"`);
      idea.proposedCutReason = null;

      if (action.accept) {
        idea.place = 'outOfScope';
        idea.pinned = false;
        summaries.push(`accepted the proposed cut: "${idea.label}" is out of scope`);
      } else {
        summaries.push(`refused the proposed cut: "${idea.label}" stays`);
      }

      return;
    }

    case 'setCutObjection': {
      const idea = transaction.touchedIdea(action.idea);
      idea.cutObjection = action.reason ? action.reason.trim() : null;
      summaries.push(idea.cutObjection ? `objects to cutting "${idea.label}": ${idea.cutObjection}` : `dropped the objection on "${idea.label}"`);

      return;
    }
  }
}
