import type { Action, Assumption, Decision } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { ASSUMPTIONS_DECISION_ID } from './DecisionContent.ts';

export type AssumptionAction = Extract<Action, { type: 'confirmAssumptions' | 'pullOutAssumption' }>;

export function applyAssumptionAction(transaction: BoardTransaction, action: AssumptionAction): void {
  const { summaries } = transaction;

  switch (action.type) {
    case 'confirmAssumptions': {
      const group = transaction.touchedDecision(ASSUMPTIONS_DECISION_ID);
      const confirmed = (action.indices ?? []).map((index) => requireAssumption(group, index));
      const pulledOut = confirmed.find((assumption) => assumption.pulledOut);

      if (pulledOut) throw new BoardActionError(`The assumption "${pulledOut.text}" was pulled out to decide on its own; reopen ${group.id} to confirm it here`);

      for (const assumption of confirmed) assumption.confirmed = true;
      settleAssumptionsWhenDone(group);
      summaries.push(`confirmed the working assumptions: ${confirmed.map((assumption) => `"${assumption.text}"`).join(', ')}`);

      return;
    }

    case 'pullOutAssumption': {
      const group = transaction.touchedDecision(ASSUMPTIONS_DECISION_ID);
      const assumption = requireAssumption(group, action.index);
      assumption.pulledOut = true;
      assumption.confirmed = false;
      settleAssumptionsWhenDone(group);
      summaries.push(`pulled out the assumption "${assumption.text}" to decide on its own`);

      return;
    }
  }
}

function settleAssumptionsWhenDone(group: Decision): void {
  if (group.assumptions.length === 0 || !group.assumptions.every((assumption) => assumption.confirmed || assumption.pulledOut)) return;
  const pulledOut = group.assumptions.filter((assumption) => assumption.pulledOut).length;
  const confirmed = group.assumptions.length - pulledOut;
  group.state = 'decided';
  group.outcome = `${confirmed} confirmed${pulledOut ? `, ${pulledOut} pulled out to decide on their own` : ''}`;
}

function requireAssumption(group: Decision, index: number): Assumption {
  const assumption = group.assumptions[index];

  if (!assumption) throw new BoardActionError(`There is no working assumption ${index}`);

  return assumption;
}
