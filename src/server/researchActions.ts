import type { Action, Research, Review } from '../shared/board.ts';
import { BoardActionError, type Transaction, requireText } from './boardStore.ts';

export function applyResearchAction(transaction: Transaction, action: Action): void {
  const board = transaction.board;
  const summaries = transaction.summaries;

  switch (action.type) {
    case 'requestResearch': {
      const question = requireText(action.question, 'question');
      const idea = action.idea ? transaction.idea(action.idea) : undefined;

      transaction.requests.push(`asked Claude to research "${question}"${idea ? ` about "${idea.label}" (idea id ${idea.id})` : ''}`);

      return;
    }

    case 'addResearch': {
      const research: Research = {
        id:          nextIdentifier(board.research),
        question:    requireText(action.question, 'question'),
        title:       action.title?.trim() ?? '',
        state:       'running',
        askedBy:     transaction.actor,
        summary:     '',
        body:        '',
        sources:     [],
        ideaIds:     (action.ideas ?? []).map((reference) => transaction.idea(reference).id),
        decisionIds: (action.decisions ?? []).map((reference) => transaction.decision(reference).id),
        revision:    transaction.nextRevision,
      };

      board.research.push(research);
      summaries.push(`started research ${research.id}: "${research.question}"`);

      return;
    }

    case 'completeResearch': {
      const research = findResearch(transaction, action.research);

      research.state = 'done';

      if (action.title) research.title = action.title.trim();
      research.summary = requireText(action.summary, 'summary');
      research.body = action.body?.trim() ?? '';
      research.sources = (action.sources ?? []).map((source) => ({ title: requireText(source.title, 'source title'), url: requireText(source.url, 'source url') }));
      research.revision = transaction.nextRevision;
      summaries.push(`finished research ${research.id}: ${research.summary}`);

      return;
    }

    case 'attachResearch': {
      const research = findResearch(transaction, action.research);
      const ideaIds = (action.ideas ?? []).map((reference) => transaction.idea(reference).id);
      const decisionIds = (action.decisions ?? []).map((reference) => transaction.decision(reference).id);

      research.ideaIds = [...new Set([...research.ideaIds, ...ideaIds])];
      research.decisionIds = [...new Set([...research.decisionIds, ...decisionIds])];
      research.revision = transaction.nextRevision;
      summaries.push(`attached research ${research.id} to ${[...ideaIds, ...decisionIds].join(', ') || 'nothing'}`);

      return;
    }

    case 'startReview': {
      setReview(transaction, action.target, { state: 'running', verdict: null, notes: '' });
      summaries.push(`started a separate review of ${action.target}`);

      return;
    }

    case 'completeReview': {
      if (!['holds', 'corrected', 'disputed'].includes(action.verdict)) throw new BoardActionError(`Unknown verdict "${action.verdict}"`);
      setReview(transaction, action.target, { state: 'done', verdict: action.verdict, notes: action.notes?.trim() ?? '' });
      summaries.push(`review of ${action.target}: ${action.verdict}`);

      return;
    }

    default: {
      const unknownAction: { type?: unknown } = action;
      throw new BoardActionError(`Unknown action type "${String(unknownAction.type)}"`);
    }
  }
}

/** `plan` reviews the plan; anything else names a research item. */
function setReview(transaction: Transaction, target: string, review: Review): void {
  if (String(target).trim().toLowerCase() === 'plan') {
    const plan = transaction.board.plan;

    if (!plan) throw new BoardActionError('There is no plan to review yet');
    plan.review = review;
    plan.revision = transaction.nextRevision;

    return;
  }

  const research = findResearch(transaction, target);

  research.review = review;
  research.revision = transaction.nextRevision;
}

function findResearch(transaction: Transaction, reference: string): Research {
  const research = transaction.board.research.find((item) => item.id.toLowerCase() === String(reference).trim().toLowerCase());

  if (!research) throw new BoardActionError(`No research ${reference}`);

  return research;
}

function nextIdentifier(research: Research[]): string {
  const highest = Math.max(0, ...research.map((item) => Number(/^R(\d+)/.exec(item.id)?.[1] ?? 0)));

  return `R${highest + 1}`;
}
