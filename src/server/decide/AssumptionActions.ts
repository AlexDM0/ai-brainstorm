import type { Action, Assumption, AssumptionReference, Decision } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { ASSUMPTIONS_DECISION_ID } from './DecisionContent.ts';

export type AssumptionAction = Extract<Action, { type: 'confirmAssumptions' | 'pullOutAssumption' }>;

export function applyAssumptionAction(transaction: BoardTransaction, action: AssumptionAction): void {
  const { summaries } = transaction;

  switch (action.type) {
    case 'confirmAssumptions': {
      const group = transaction.touchedDecision(ASSUMPTIONS_DECISION_ID);

      if (!action.assumptions?.length) throw unnamedAssumption();
      const confirmed = action.assumptions.map((reference) => requireAssumption(group, reference));
      const pulledOut = confirmed.find((assumption) => assumption.pulledOut);

      if (pulledOut) throw new BoardActionError(`The assumption "${pulledOut.text}" was pulled out to decide on its own; reopen ${group.id} to confirm it here`);

      for (const assumption of confirmed) assumption.confirmed = true;
      settleAssumptionsWhenDone(group);
      summaries.push(`confirmed the working assumptions: ${confirmed.map((assumption) => `"${assumption.text}"`).join(', ')}`);

      return;
    }

    case 'pullOutAssumption': {
      const group = transaction.touchedDecision(ASSUMPTIONS_DECISION_ID);
      const assumption = requireAssumption(group, action);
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

/** A request can leave out either field. */
function requireAssumption(group: Decision, { index, text }: Partial<AssumptionReference>): Assumption {
  if (!Number.isFinite(index) || String(text) !== text) throw unnamedAssumption();
  const assumption = group.assumptions[Number(index)];

  if (assumption?.text !== text) throw new BoardActionError('The working assumptions changed in the meantime; look at the list again');

  return assumption;
}

function unnamedAssumption(): BoardActionError {
  return new BoardActionError('Name each working assumption by its position, "index", and its "text"');
}
