import type { Action } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { requireText } from '../transaction/RequireText.ts';
import { clearOutcome } from './DecisionContent.ts';
import { DecisionUtil } from './utils/DecisionUtil.ts';

export type DecisionAnswerAction = Extract<Action, { type: 'answerDecision' | 'confirmCurrent' | 'decide' | 'reopenDecision' }>;

export function applyDecisionAnswerAction(transaction: BoardTransaction, action: DecisionAnswerAction): void {
  const { board, summaries } = transaction;

  switch (action.type) {
    case 'answerDecision': {
      const decision = transaction.touchedDecision(action.decision);
      const optionKey = action.option ? DecisionUtil.requireOption(decision, action.option).key : null;
      const text = action.text?.trim() || null;

      if (!optionKey && !text) throw new BoardActionError('An answer needs an option or a text');
      decision.answer = { optionKey, text };
      decision.state = 'answered';
      decision.outcome = null;
      decision.claudeReply = null;
      const chosen = optionKey ? `option ${optionKey} (${DecisionUtil.requireOption(decision, optionKey).label})` : '';
      const affected = markDependentsForRecheck(transaction, decision.id);

      transaction.addRequest(
        `answered ${decision.id}: ${[chosen, text ? `"${text}"` : ''].filter(Boolean).join(', ')}${affected.length ? `; may affect ${affected.join(', ')}` : ''}`,
      );

      return;
    }

    case 'confirmCurrent': {
      const confirmed = (action.decisions ?? []).map((reference) => transaction.touchedDecision(reference));

      for (const decision of confirmed) decision.awaitingRecheck = null;
      summaries.push(`checked ${confirmed.map((decision) => decision.id).join(', ')}: still current`);

      return;
    }

    case 'decide': {
      const decision = transaction.touchedDecision(action.decision);
      decision.awaitingRecheck = null;
      decision.outcome = requireText(action.outcome, 'outcome');
      decision.state = 'decided';
      decision.waitingOn = null;

      if (action.option) decision.answer = { optionKey: DecisionUtil.requireOption(decision, action.option).key, text: decision.answer?.text ?? null };
      summaries.push(`decided ${decision.id}: ${decision.outcome}`);

      return;
    }

    case 'reopenDecision': {
      const decision = transaction.touchedDecision(action.decision);
      decision.state = 'open';
      decision.waitingOn = null;
      clearOutcome(decision);
      decision.answer = null;
      decision.claudeReply = null;
      board.focusDecisionId = decision.id;
      const marked: string[] = [];

      for (const dependent of board.decisions) {
        if (!dependent.dependsOn.includes(decision.id) || dependent.state !== 'decided') continue;
        transaction.touch('decision', dependent.id);
        dependent.state = 'toCheck';
        marked.push(dependent.id);
      }

      summaries.push(`reopened ${DecisionUtil.describe(decision)}${marked.length ? `; to check: ${marked.join(', ')}` : ''}`);

      return;
    }
  }
}

/**
 * Marks every point that depends on this one, directly or through others, as waiting for Claude to check it again. A parked
 * point is not checked itself, but what depends on it is.
 */
function markDependentsForRecheck(transaction: BoardTransaction, answeredId: string): string[] {
  const affected: string[] = [];
  const reached = new Set([answeredId]);
  const queue = [answeredId];

  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const dependent of transaction.board.decisions) {
      if (!dependent.dependsOn.includes(current) || reached.has(dependent.id) || dependent.state === 'dropped') continue;
      reached.add(dependent.id);
      queue.push(dependent.id);

      if (dependent.state === 'parked') continue;
      transaction.touch('decision', dependent.id);
      dependent.awaitingRecheck = answeredId;
      affected.push(dependent.id);
    }
  }

  return affected;
}
