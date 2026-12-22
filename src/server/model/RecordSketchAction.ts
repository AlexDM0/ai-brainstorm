import type { Board } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import type { SketchAction, SketchEvent, SketchTransaction } from './@types/SketchActionTypes.ts';
import { applySketchAction, requireModellingStarted } from './SketchActions.ts';
import { SketchRefusedError } from './SketchRefusedError.ts';
import type { SketchSourceHistory } from './SketchSourceHistory.ts';
import { SketchWordingUtil } from './utils/SketchWordingUtil.ts';

/** Applies a sketch action and words what it did, or why it is refused, for the history and the sender. */
export function recordSketchAction(transaction: BoardTransaction, sketchSources: SketchSourceHistory, action: SketchAction): void {
  const event = withWordedRefusal(() => applySketchAction(sketchTransactionFor(transaction, sketchSources), action));

  if (!event) return;
  const summary = SketchWordingUtil.eventSentence(event);
  const isRequest = isRequestToClaude(event);

  if ((isRequest ? transaction.requests : transaction.summaries).includes(summary)) return;

  if (isRequest) transaction.addRequest(summary);
  else transaction.summaries.push(summary);
}

/** Refuses to open the Model phase before the step has started. */
export function requireModelPhase(board: Board): void {
  withWordedRefusal(() => requireModellingStarted(board));
}

function sketchTransactionFor(transaction: BoardTransaction, sketchSources: SketchSourceHistory): SketchTransaction {
  return {
    board:             transaction.board,
    actor:             transaction.actor,
    touch:             (kind, id) => transaction.touch(kind, id),
    sourceAt:          (sketchId, revision) => sketchSources.sourceAt(sketchId, revision),
    codeNamesAt:       (revision) => sketchSources.codeNamesAt(revision),
    sharedCodeNamesAt: (sketchId, revision) => sketchSources.sharedCodeNamesAt(sketchId, revision),
    rememberEdit:      (editId, edit) => sketchSources.rememberEdit(editId, edit),
    acceptedEdit:      (editId) => sketchSources.acceptedEdit(editId),
    editIsReplaced:    (editId) => sketchSources.editIsReplaced(editId),
  };
}

function isRequestToClaude(event: SketchEvent): boolean {
  return event.kind === 'modellingRequested' || event.kind === 'changeAsked';
}

function withWordedRefusal<Result>(run: () => Result): Result {
  try {
    return run();
  } catch (error) {
    if (error instanceof SketchRefusedError) throw new BoardActionError(SketchWordingUtil.refusalSentence(error.refusal));

    throw error;
  }
}
