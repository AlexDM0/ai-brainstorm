import type { Decision, DecisionOption } from '../../../shared/board.ts';
import { BoardActionError } from '../../transaction/BoardActionError.ts';

function describe(decision: Decision): string {
  return `${decision.id} "${decision.title}"`;
}

function findOption(decision: Decision, key: string): DecisionOption | undefined {
  return decision.options.find((candidate) => candidate.key.trim().toLowerCase() === String(key).trim().toLowerCase());
}

function requireOption(decision: Decision, key: string): DecisionOption {
  const option = findOption(decision, key);

  if (!option) throw new BoardActionError(`${decision.id} has no option ${key}`);

  return option;
}

/** Names a decision in a history sentence, and finds an option in it. */
export const DecisionUtil = { describe, findOption, requireOption } as const;
