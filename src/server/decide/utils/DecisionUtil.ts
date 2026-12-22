import type { Decision, DecisionOption } from '../../../shared/board.ts';
import { BoardActionError } from '../../transaction/BoardActionError.ts';

function describe(decision: Decision): string {
  return `${decision.id} "${decision.title}"`;
}

function requireOption(decision: Decision, key: string): DecisionOption {
  const option = decision.options.find((candidate) => candidate.key.toLowerCase() === String(key).trim().toLowerCase());

  if (!option) throw new BoardActionError(`${decision.id} has no option ${key}`);

  return option;
}

/** Names a decision in a history sentence, and finds an option in it. */
export const DecisionUtil = { describe, requireOption } as const;
