import type { Action } from '../../shared/board.ts';
import { applyAssumptionAction } from '../decide/AssumptionActions.ts';
import { applyDecisionAnswerAction } from '../decide/DecisionAnswerActions.ts';
import { applyDecisionListAction } from '../decide/DecisionListActions.ts';
import { applyClusterAction } from '../explore/ClusterActions.ts';
import { applyCutAction } from '../explore/CutActions.ts';
import { applyIdeaAction } from '../explore/IdeaActions.ts';
import { applyLinkAction } from '../explore/LinkActions.ts';
import { applyPlaceAction } from '../explore/PlaceActions.ts';
import { recordSketchAction, requireModelPhase } from '../model/RecordSketchAction.ts';
import { isSketchAction } from '../model/SketchActions.ts';
import type { SketchSourceHistory } from '../model/SketchSourceHistory.ts';
import { applyPlanAction } from '../plan/PlanActions.ts';
import { applyResearchAction } from '../research/ResearchActions.ts';
import { applySessionAction } from '../session/SessionActions.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';

/** Hands an action to the feature it belongs to. */
export function applyAction(transaction: BoardTransaction, sketchSources: SketchSourceHistory, action: Action): void {
  if (isSketchAction(action)) return recordSketchAction(transaction, sketchSources, action);

  if (action.type === 'setPhase' && action.phase === 'model') requireModelPhase(transaction.board);

  switch (action.type) {
    case 'setTopic':
    case 'setPhase':
    case 'endSession':
      return applySessionAction(transaction, action);

    case 'addIdea':
    case 'describeIdea':
    case 'pin':
    case 'rename':
    case 'merge':
    case 'removeIdea':
      return applyIdeaAction(transaction, action);

    case 'move':
    case 'rankPossibilities':
      return applyPlaceAction(transaction, action);

    case 'proposeCut':
    case 'answerProposedCut':
    case 'setCutObjection':
      return applyCutAction(transaction, action);

    case 'link':
    case 'unlink':
      return applyLinkAction(transaction, action);

    case 'cluster':
    case 'foldCluster':
    case 'removeCluster':
      return applyClusterAction(transaction, action);

    case 'requestDecisionList':
    case 'proposeDecisions':
    case 'addDecision':
    case 'updateDecision':
    case 'startDeciding':
    case 'focusDecision':
    case 'dropDecision':
    case 'parkDecision':
    case 'removeDecision':
      return applyDecisionListAction(transaction, action);

    case 'answerDecision':
    case 'confirmCurrent':
    case 'decide':
    case 'reopenDecision':
      return applyDecisionAnswerAction(transaction, action);

    case 'confirmAssumptions':
    case 'pullOutAssumption':
      return applyAssumptionAction(transaction, action);

    case 'requestPlan':
    case 'setPlanProgress':
    case 'setPlan':
    case 'commentOnPlan':
    case 'resolvePlanComment':
      return applyPlanAction(transaction, action);

    case 'requestResearch':
    case 'addResearch':
    case 'completeResearch':
    case 'attachResearch':
    case 'startReview':
    case 'completeReview':
      return applyResearchAction(transaction, action);

    default: {
      const unknownAction: { type?: unknown } = action satisfies never;
      throw new BoardActionError(`Unknown action type "${String(unknownAction.type)}"`);
    }
  }
}
