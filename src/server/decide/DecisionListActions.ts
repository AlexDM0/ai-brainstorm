import type { Action, Board, Decision, DecisionState } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { requireText } from '../transaction/RequireText.ts';
import { ASSUMPTIONS_DECISION_ID, createDecision, fillInDecision } from './DecisionContent.ts';
import { DecisionUtil } from './utils/DecisionUtil.ts';

const DECISION_STATES: Record<DecisionState, true> = { proposed: true, open: true, answered: true, waiting: true, toCheck: true, decided: true, dropped: true, parked: true };

export type DecisionListAction = Extract<Action, { type: 'requestDecisionList' | 'proposeDecisions' | 'addDecision' | 'updateDecision' | 'startDeciding' | 'focusDecision' | 'dropDecision' | 'parkDecision' | 'removeDecision' }>;

export function applyDecisionListAction(transaction: BoardTransaction, action: DecisionListAction): void {
  const { board, summaries } = transaction;

  switch (action.type) {
    case 'requestDecisionList': {
      const openPoints = requireTexts(action.openPoints ?? [], 'openPoints');

      board.decisionListRequested = true;
      board.phase = 'decide';
      transaction.requests.push(`asked Claude to draft the decision list${openPoints.length ? `, with the open points of the sketches: ${openPoints.join('; ')}` : ''}`);

      return;
    }

    case 'proposeDecisions': {
      if (board.decisionsStarted) throw new BoardActionError('Deciding has started; use addDecision or updateDecision');
      board.decisionListRequested = false;

      for (const proposed of board.decisions) transaction.touch('decision', proposed.id);
      board.decisions = [];

      for (const content of action.decisions ?? []) {
        const kind = content.kind ?? 'contested';
        const identifier = kind === 'assumptions' ? ASSUMPTIONS_DECISION_ID : nextDecisionId(board);
        board.decisions.push(createDecision(transaction, identifier, { ...content, kind }, 'open'));
      }

      requireDependenciesOnList(board.decisions);
      // There is no correction pass: the list is worked through at once, and a wrong question is fixed when it comes up.
      board.decisionsStarted = board.decisions.length > 0;
      board.focusDecisionId = board.decisions[0]?.id ?? null;
      summaries.push(`proposed ${board.decisions.length} decision points and started deciding: ${board.decisions.map(DecisionUtil.describe).join('; ')}`);

      return;
    }

    case 'addDecision': {
      const kind = action.kind ?? 'raised';
      const identifier = kind === 'assumptions' ? ASSUMPTIONS_DECISION_ID : nextDecisionId(board);

      if (board.decisions.some((decision) => decision.id === identifier)) throw new BoardActionError(`${identifier} already exists`);
      const decision = createDecision(transaction, identifier, { ...action, kind }, board.decisionsStarted ? 'open' : 'proposed');
      board.decisions.push(decision);
      summaries.push(`added ${DecisionUtil.describe(decision)}`);

      return;
    }

    case 'updateDecision': {
      const decision = transaction.touchedDecision(action.decision);
      const changed = fillInDecision(transaction, decision, action);

      decision.awaitingRecheck = null;

      if (action.state !== undefined && action.state !== null) {
        if (!Object.keys(DECISION_STATES).includes(action.state)) throw new BoardActionError(`Unknown decision state "${action.state}"`);
        decision.state = action.state;
        changed.push(`state ${action.state}`);
      }

      summaries.push(`updated ${decision.id} (${changed.join(', ') || 'nothing'})${action.title ? `: "${decision.title}"` : ''}`);

      return;
    }

    case 'startDeciding': {
      board.decisionsStarted = true;

      for (const decision of board.decisions) {
        if (decision.state !== 'proposed') continue;
        transaction.touch('decision', decision.id);
        decision.state = 'open';
      }

      board.focusDecisionId = board.decisions.find((decision) => decision.state === 'open')?.id ?? null;
      summaries.push(`started deciding with ${board.decisions.filter((decision) => decision.state === 'open').length} points`);

      return;
    }

    case 'focusDecision': {
      // The focus belongs to the board: the decision itself does not change, so this alone is nothing to undo.
      const decision = transaction.decision(action.decision);
      board.focusDecisionId = decision.id;
      summaries.push(`focused ${DecisionUtil.describe(decision)}`);

      return;
    }

    case 'dropDecision': {
      const decision = transaction.touchedDecision(action.decision);
      decision.state = 'dropped';
      summaries.push(`dropped ${DecisionUtil.describe(decision)}`);

      return;
    }

    case 'parkDecision': {
      const decision = transaction.touchedDecision(action.decision);
      decision.state = 'parked';
      summaries.push(`parked ${DecisionUtil.describe(decision)}`);

      return;
    }

    case 'removeDecision': {
      const decision = transaction.touchedDecision(action.decision);

      board.decisions = board.decisions.filter((candidate) => candidate.id !== decision.id);

      if (board.focusDecisionId === decision.id) board.focusDecisionId = board.decisions.find((candidate) => candidate.state === 'open')?.id ?? null;
      summaries.push(`removed ${DecisionUtil.describe(decision)} from the list`);

      return;
    }
  }
}

function nextDecisionId(board: Board): string {
  board.decisionCount += 1;

  return `D${board.decisionCount}`;
}

/** Claude writes the numbers before the server gives them out, and a list goes on after the numbers of earlier points. */
function requireDependenciesOnList(decisions: Decision[]): void {
  const ids = decisions.map((decision) => decision.id);

  for (const { title, dependsOn } of decisions) {
    const missing = dependsOn.find((id) => !ids.includes(id));

    if (missing === undefined) continue;
    throw new BoardActionError(`The point "${title}" depends on ${missing}, which is not on this list; the points of this list get the numbers ${ids.join(', ')}. Send it again with those`);
  }
}

function requireTexts(values: string[], fieldName: string): string[] {
  if (!Array.isArray(values) || values.some((value) => String(value) !== value)) throw new BoardActionError(`"${fieldName}" must be a list of texts`);

  return values.map((value) => requireText(value, fieldName));
}
