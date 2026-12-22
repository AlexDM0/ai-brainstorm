import type { Action, Review } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { requireText } from '../transaction/RequireText.ts';

const EXCERPT_CHARACTERS_KEPT = 160;

export type PlanAction = Extract<Action, { type: 'requestPlan' | 'setPlanProgress' | 'setPlan' | 'commentOnPlan' | 'resolvePlanComment' }>;

export function applyPlanAction(transaction: BoardTransaction, action: PlanAction): void {
  const { board, summaries, requests } = transaction;

  switch (action.type) {
    case 'requestPlan': {
      board.planRequested = true;
      board.planProgress = 'Starting';
      board.phase = 'plan';
      requests.push('asked Claude to write the plan');

      return;
    }

    case 'setPlanProgress': {
      board.planProgress = action.step?.trim() || null;

      if (!board.planProgress) board.planRequested = false;
      summaries.push(board.planProgress ? `plan: ${board.planProgress}` : 'plan: done');

      return;
    }

    case 'setPlan': {
      board.plan = {
        comments:    board.plan?.comments ?? [],
        markdown:    requireText(action.markdown, 'markdown'),
        updatedNote: action.updatedNote ?? null,
        review:      reviewAfterRewrite(board.plan?.review),
        revision:    transaction.nextRevision,
      };
      summaries.push(action.updatedNote ? `rewrote the plan: ${action.updatedNote}` : 'wrote the plan');

      return;
    }

    case 'commentOnPlan': {
      const plan = board.plan;

      if (!plan) throw new BoardActionError('There is no plan to comment on');
      const comments = plan.comments ?? [];

      board.planCommentCount += 1;

      const comment = {
        id:         `C${board.planCommentCount}`,
        blockIndex: Number(action.blockIndex) || 0,
        excerpt:    requireText(action.excerpt, 'excerpt').slice(0, EXCERPT_CHARACTERS_KEPT),
        text:       requireText(action.text, 'text'),
        revision:   transaction.nextRevision,
      };

      plan.comments = [...comments, comment];
      plan.revision = transaction.nextRevision;
      requests.push(`commented on the plan (${comment.id}) at "${comment.excerpt}": ${comment.text}`);

      return;
    }

    case 'resolvePlanComment': {
      const plan = board.plan;
      const comment = plan?.comments?.find((candidate) => candidate.id.toLowerCase() === String(action.comment).trim().toLowerCase());

      if (!plan || !comment) throw new BoardActionError(`No plan comment ${action.comment}`);
      plan.comments = (plan.comments ?? []).filter((candidate) => candidate !== comment);
      plan.revision = transaction.nextRevision;
      summaries.push(`resolved plan comment ${comment.id}`);

      return;
    }
  }
}

/** The first rewrite after a review takes in what it found; nobody checked the text of a next one. */
function reviewAfterRewrite(review: Review | null | undefined): Review | null | undefined {
  if (review?.state !== 'done') return review;

  return review.coversRewrite ? null : { ...review, coversRewrite: true };
}
