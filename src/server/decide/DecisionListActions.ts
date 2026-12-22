import type { Action, Board, Decision, DecisionContent, DecisionState } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { requireText } from '../transaction/RequireText.ts';
import { ASSUMPTIONS_DECISION_ID, clearOutcome, createDecision, dependencyIdsFor, fillInDecision } from './DecisionContent.ts';
import { DecisionUtil } from './utils/DecisionUtil.ts';

const DECISION_STATES: Record<DecisionState, true> = { proposed: true, open: true, answered: true, waiting: true, toCheck: true, decided: true, dropped: true, parked: true };
const UNSETTLED_STATES: DecisionState[] = ['proposed', 'open', 'answered', 'waiting'];

export type DecisionListAction = Extract<Action, { type: 'requestDecisionList' | 'proposeDecisions' | 'addDecision' | 'updateDecision' | 'startDeciding' | 'focusDecision' | 'dropDecision' | 'parkDecision' | 'removeDecision' }>;

export function applyDecisionListAction(transaction: BoardTransaction, action: DecisionListAction): void {
  const { board, summaries } = transaction;

  switch (action.type) {
    case 'requestDecisionList': {
      const openPoints = requireTexts(action.openPoints ?? [], 'openPoints');

      board.decisionListRequested = true;
      board.phase = 'decide';
      transaction.addRequest(`asked Claude to draft the decision list${openPoints.length ? `, with the open points of the sketches: ${openPoints.join('; ')}` : ''}`);

      return;
    }

    case 'proposeDecisions': {
      if (board.decisionsStarted && board.decisions.length > 0) throw new BoardActionError('Deciding has started; use addDecision or updateDecision');
      board.decisionListRequested = false;

      for (const proposed of board.decisions) transaction.touch('decision', proposed.id);
      board.decisions = [];

      const contents = action.decisions ?? [];
      // A point can depend on a later one, so what each depends on comes once all of them have a number.
      const added = contents.map((content) => addToList(transaction, { ...content, kind: content.kind ?? 'contested', dependsOn: [] }, 'open'));

      added.forEach((decision, index) => {
        const references = contents[index]?.dependsOn ?? [];
        requireDependenciesOnList(transaction, decision, references);
        decision.dependsOn = dependencyIdsFor(transaction, decision, references);
      });
      // There is no correction pass: the list is worked through at once, and a wrong question is fixed when it comes up.
      board.decisionsStarted = board.decisions.length > 0;
      board.focusDecisionId = board.decisions[0]?.id ?? null;
      summaries.push(`proposed ${board.decisions.length} decision points and started deciding: ${board.decisions.map(DecisionUtil.describe).join('; ')}`);

      return;
    }

    case 'addDecision': {
      const decision = addToList(transaction, { ...action, kind: action.kind ?? 'raised' }, board.decisionsStarted ? 'open' : 'proposed');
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

      if (decision.state === 'open') decision.waitingOn = null;

      if (decision.outcome !== null && UNSETTLED_STATES.includes(decision.state)) clearOutcome(decision);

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
      decision.awaitingRecheck = null;
      summaries.push(`dropped ${DecisionUtil.describe(decision)}`);

      return;
    }

    case 'parkDecision': {
      const decision = transaction.touchedDecision(action.decision);
      decision.state = 'parked';
      decision.awaitingRecheck = null;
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

function addToList(transaction: BoardTransaction, content: DecisionContent, state: DecisionState): Decision {
  const { board } = transaction;
  const identifier = content.kind === 'assumptions' ? ASSUMPTIONS_DECISION_ID : nextDecisionId(board);

  if (board.decisions.some((decision) => decision.id === identifier)) throw new BoardActionError(`${identifier} already exists`);
  const decision = createDecision(transaction, identifier, content, state);
  board.decisions.push(decision);

  return decision;
}

/** Claude writes the numbers before the server gives them out, and a list goes on after the numbers of earlier points. */
function requireDependenciesOnList(transaction: BoardTransaction, { title }: Decision, references: string[]): void {
  const missing = references.find((reference) => !transaction.findDecision(reference));

  if (missing === undefined) return;
  const ids = transaction.board.decisions.map((decision) => decision.id);
  throw new BoardActionError(`The point "${title}" depends on ${missing}, which is not on this list; the points of this list get the numbers ${ids.join(', ')}. Send it again with those`);
}

function requireTexts(values: string[], fieldName: string): string[] {
  if (!Array.isArray(values) || values.some((value) => String(value) !== value)) throw new BoardActionError(`"${fieldName}" must be a list of texts`);

  return values.map((value) => requireText(value, fieldName));
}
