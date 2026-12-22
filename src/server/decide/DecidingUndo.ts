import type { Board, DecisionState } from '../../shared/board.ts';

type DecidingFields = Pick<Board, 'decisionsStarted' | 'focusDecisionId' | 'phase'>;

/** Where the session was before and after User's action, next to the decisions themselves. */
export interface DecidingUndoStep {
  before:      DecidingFields;
  after:       DecidingFields;
  statesAfter: ReadonlyMap<string, DecisionState>;
}

const HANDLED_STATES: DecisionState[] = ['answered', 'decided', 'dropped', 'parked'];

/** Null for an action that was not about deciding: its undo leaves the phase and the point in focus alone. */
export function decidingUndoStepFor(before: Board, after: Board, touchedDecisionIds: string[]): DecidingUndoStep | null {
  if (touchedDecisionIds.length === 0 && before.decisionsStarted === after.decisionsStarted) return null;

  return { before: decidingFieldsOf(before), after: decidingFieldsOf(after), statesAfter: new Map(after.decisions.map((decision) => [decision.id, decision.state])) };
}

/** True when the action started deciding and work was done on the points since: turning it off would leave that to be wiped. */
export function decidingWentOnSince(board: Board, { before, after, statesAfter }: DecidingUndoStep): boolean {
  if (before.decisionsStarted || !after.decisionsStarted) return false;

  return board.decisions.some(({ id, state }) => !statesAfter.has(id) || (HANDLED_STATES.includes(state) && statesAfter.get(id) !== state));
}

/** Puts back each field that still is as the action left it. Comes after the decisions are restored, since the point that was in focus can be gone. */
export function undoDecidingStep(board: Board, { before, after }: DecidingUndoStep): void {
  const isOnList = (id: string | null) => board.decisions.some((decision) => decision.id === id);

  if (board.decisionsStarted === after.decisionsStarted) board.decisionsStarted = before.decisionsStarted;

  if (board.phase === after.phase) board.phase = before.phase;

  if (board.focusDecisionId === after.focusDecisionId && (before.focusDecisionId === null || isOnList(before.focusDecisionId))) board.focusDecisionId = before.focusDecisionId;

  if (!isOnList(board.focusDecisionId)) board.focusDecisionId = null;
}

function decidingFieldsOf({ decisionsStarted, focusDecisionId, phase }: Board): DecidingFields {
  return { decisionsStarted, focusDecisionId, phase };
}
