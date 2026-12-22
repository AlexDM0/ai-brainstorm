import type { Board, Decision } from '../shared/board.ts';

export function focusedDecision(board: Board): Decision | undefined {
  return board.decisions.find((decision) => decision.id === board.focusDecisionId);
}
