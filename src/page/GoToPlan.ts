import type { Action, Board } from '../shared/board.ts';

/** With no plan yet, Claude is asked to write one, once; the Plan page then shows its progress. */
export function goToPlan(board: Board): Action {
  return board.plan || planIsBeingWritten(board) ? { type: 'setPhase', phase: 'plan' } : { type: 'requestPlan' };
}

/** Claude can also start on the plan from the chat, without a request on the page. */
export function planIsBeingWritten({ planRequested, planProgress }: Board): boolean {
  return Boolean(planRequested || planProgress);
}
