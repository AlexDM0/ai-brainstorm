import {
  type Action,
  type Decision,
  type DecisionContent,
  type DecisionKind,
  type DecisionOption,
  PHASES,
  phaseTitles,
} from '../shared/board.ts';
import { BoardActionError, type Transaction, requireText } from './boardStore.ts';
import { SketchWordingUtil } from './model/utils/SketchWordingUtil.ts';
import { applyResearchAction } from './researchActions.ts';

const assumptionsIdentifier = 'A';
const decisionKinds: DecisionKind[] = ['redLine', 'contested', 'assumptions', 'raised'];

export function applyDecisionAction(transaction: Transaction, action: Action): void {
  const board = transaction.board;
  const summaries = transaction.summaries;

  switch (action.type) {
    case 'setPhase': {
      if (!PHASES.includes(action.phase)) throw new BoardActionError(`Unknown phase "${action.phase}"`);

      if (action.phase === 'model' && !board.modelStarted) throw new BoardActionError(SketchWordingUtil.refusalSentence({ reason: 'modellingNotStarted' }));
      board.phase = action.phase;
      summaries.push(`moved the session to ${phaseTitles[action.phase]}`);

      return;
    }

    case 'commentOnPlan': {
      const plan = board.plan;

      if (!plan) throw new BoardActionError('There is no plan to comment on');
      const comments = plan.comments ?? [];
      const highest = Math.max(0, ...comments.map((comment) => Number(comment.id.slice(1)) || 0));

      const comment = {
        id:         `C${highest + 1}`,
        blockIndex: Number(action.blockIndex) || 0,
        excerpt:    requireText(action.excerpt, 'excerpt').slice(0, 160),
        text:       requireText(action.text, 'text'),
        revision:   transaction.nextRevision,
      };

      plan.comments = [...comments, comment];
      plan.revision = transaction.nextRevision;
      transaction.requests.push(`commented on the plan (${comment.id}) at "${comment.excerpt}": ${comment.text}`);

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

    case 'requestPlan': {
      board.planRequested = true;
      board.planProgress = 'Starting';
      board.phase = 'plan';
      transaction.requests.push('asked Claude to write the plan');

      return;
    }

    case 'setPlanProgress': {
      board.planProgress = action.step?.trim() || null;

      if (!board.planProgress) board.planRequested = false;
      summaries.push(board.planProgress ? `plan: ${board.planProgress}` : 'plan: done');

      return;
    }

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
        const identifier = kind === 'assumptions' ? assumptionsIdentifier : nextIdentifier(board.decisions);
        board.decisions.push(createDecision(transaction, identifier, content, 'open'));
      }

      // There is no correction pass: the list is worked through at once, and a wrong question is fixed when it comes up.
      board.decisionsStarted = board.decisions.length > 0;
      board.focusDecisionId = board.decisions[0]?.id ?? null;
      summaries.push(`proposed ${board.decisions.length} decision points and started deciding: ${board.decisions.map(describe).join('; ')}`);

      return;
    }

    case 'addDecision': {
      const kind = action.kind ?? 'raised';
      const identifier = kind === 'assumptions' ? assumptionsIdentifier : nextIdentifier(board.decisions);

      if (board.decisions.some((decision) => decision.id === identifier)) throw new BoardActionError(`${identifier} already exists`);
      const decision = createDecision(transaction, identifier, { ...action, kind }, board.decisionsStarted ? 'open' : 'proposed');
      board.decisions.push(decision);
      summaries.push(`added ${describe(decision)}`);

      return;
    }

    case 'updateDecision': {
      const decision = transaction.decision(action.decision);
      const changed = applyContent(transaction, decision, action);

      decision.awaitingRecheck = null;

      if (action.state) {
        decision.state = action.state;
        changed.push(`state ${action.state}`);
      }

      summaries.push(`updated ${decision.id} (${changed.join(', ') || 'nothing'})${action.title ? `: "${decision.title}"` : ''}`);

      return;
    }

    case 'dropDecision': {
      const decision = transaction.decision(action.decision);
      decision.state = 'dropped';
      summaries.push(`dropped ${describe(decision)}`);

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
      const decision = transaction.decision(action.decision);
      board.focusDecisionId = decision.id;
      summaries.push(`focused ${describe(decision)}`);

      return;
    }

    case 'answerDecision': {
      const decision = transaction.decision(action.decision);
      const optionKey = action.option ? requireOption(decision, action.option).key : null;
      const text = action.text?.trim() || null;

      if (!optionKey && !text) throw new BoardActionError('An answer needs an option or a text');
      decision.answer = { optionKey, text };
      decision.state = 'answered';
      decision.claudeReply = null;
      const chosen = optionKey ? `option ${optionKey} (${requireOption(decision, optionKey).label})` : '';
      const affected = markDependentsForRecheck(transaction, decision.id);

      transaction.requests.push(
        `answered ${decision.id}: ${[chosen, text ? `"${text}"` : ''].filter(Boolean).join(', ')}${affected.length ? `; may affect ${affected.join(', ')}` : ''}`,
      );

      return;
    }

    case 'confirmCurrent': {
      const confirmed = (action.decisions ?? []).map((reference) => transaction.decision(reference));

      for (const decision of confirmed) decision.awaitingRecheck = null;
      summaries.push(`checked ${confirmed.map((decision) => decision.id).join(', ')}: still current`);

      return;
    }

    case 'decide': {
      const decision = transaction.decision(action.decision);
      decision.awaitingRecheck = null;
      decision.outcome = requireText(action.outcome, 'outcome');
      decision.state = 'decided';
      decision.waitingOn = null;

      if (action.option) decision.answer = { optionKey: requireOption(decision, action.option).key, text: decision.answer?.text ?? null };
      summaries.push(`decided ${decision.id}: ${decision.outcome}`);

      return;
    }

    case 'removeDecision': {
      const decision = transaction.decision(action.decision);

      board.decisions = board.decisions.filter((candidate) => candidate.id !== decision.id);

      if (board.focusDecisionId === decision.id) board.focusDecisionId = board.decisions.find((candidate) => candidate.state === 'open')?.id ?? null;
      summaries.push(`removed ${describe(decision)} from the list`);

      return;
    }

    case 'parkDecision': {
      const decision = transaction.decision(action.decision);
      decision.state = 'parked';
      summaries.push(`parked ${describe(decision)}`);

      return;
    }

    case 'reopenDecision': {
      const decision = transaction.decision(action.decision);
      decision.state = 'open';
      decision.outcome = null;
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

      summaries.push(`reopened ${describe(decision)}${marked.length ? `; to check: ${marked.join(', ')}` : ''}`);

      return;
    }

    case 'confirmAssumptions': {
      const group = transaction.decision(assumptionsIdentifier);
      const confirmed = (action.indices ?? []).map((index) => requireAssumption(group, index));

      for (const assumption of confirmed) assumption.confirmed = true;
      settleAssumptionsWhenDone(group);
      summaries.push(`confirmed the working assumptions: ${confirmed.map((assumption) => `"${assumption.text}"`).join(', ')}`);

      return;
    }

    case 'pullOutAssumption': {
      const group = transaction.decision(assumptionsIdentifier);
      const assumption = requireAssumption(group, action.index);
      assumption.pulledOut = true;
      settleAssumptionsWhenDone(group);
      summaries.push(`pulled out the assumption "${assumption.text}" to decide on its own`);

      return;
    }

    case 'setPlan': {
      board.plan = {
        comments: board.plan?.comments ?? [], markdown: requireText(action.markdown, 'markdown'), updatedNote: action.updatedNote ?? null, revision: transaction.nextRevision };
      summaries.push(action.updatedNote ? `rewrote the plan: ${action.updatedNote}` : 'wrote the plan');

      return;
    }

    case 'endSession': {
      board.ending = requireText(action.choice, 'choice');
      summaries.push(`ended the session: ${board.ending}`);

      return;
    }

    default:
      applyResearchAction(transaction, action);
  }
}

function createDecision(transaction: Transaction, identifier: string, content: DecisionContent, state: Decision['state']): Decision {
  if (content.kind && !decisionKinds.includes(content.kind)) throw new BoardActionError(`Unknown decision kind "${content.kind}"`);

  const decision: Decision = {
    id:                identifier,
    title:             identifier === assumptionsIdentifier ? content.title?.trim() || 'Working assumptions' : requireText(content.title, 'title'),
    kind:              content.kind ?? 'raised',
    state,
    sourceIdeaIds:     [],
    whyItMatters:      '',
    buildsOn:          '',
    dependsOn:         [],
    facts:             [],
    options:           [],
    position:          '',
    positionOptionKey: null,
    flip:              '',
    waitingOn:         null,
    answer:            null,
    claudeReply:       null,
    outcome:           null,
    assumptions:       [],
    revision:          0,
  };

  transaction.touch('decision', identifier);
  applyContent(transaction, decision, content);

  return decision;
}

/** Copies the fields that are present and names them, for the history line. */
function applyContent(transaction: Transaction, decision: Decision, content: DecisionContent): string[] {
  const changed: string[] = [];

  if (content.title !== undefined) {
    decision.title = requireText(content.title, 'title');
    changed.push('title');
  }

  if (content.kind !== undefined) decision.kind = content.kind;

  if (content.sources !== undefined) {
    decision.sourceIdeaIds = content.sources.map((reference) => transaction.idea(reference).id);
    changed.push('sources');
  }

  const textFields = ['whyItMatters', 'buildsOn', 'position', 'flip', 'illustration'] as const;

  for (const field of textFields) {
    if (content[field] === undefined) continue;
    decision[field] = String(content[field]).trim();
    changed.push(field);
  }

  if (content.dependsOn !== undefined) {
    decision.dependsOn = content.dependsOn;
    changed.push('dependsOn');
  }

  if (content.facts !== undefined) {
    decision.facts = content.facts.map((fact) => ({ text: requireText(fact.text, 'fact text'), source: fact.source ?? '', verified: Boolean(fact.verified) }));
    changed.push('facts');
  }

  if (content.options !== undefined) {
    decision.options = content.options.map((option, index): DecisionOption => ({
      key:         (option.key || String.fromCharCode(65 + index)).toUpperCase(),
      label:       requireText(option.label, 'option label'),
      author:      option.author ?? 'claude',
      caseFor:     option.caseFor ?? '',
      caseAgainst: option.caseAgainst ?? '',
      leadsTo:     option.leadsTo ?? '',
    }));
    changed.push('options');
  }

  if (content.positionOption !== undefined) {
    decision.positionOptionKey = content.positionOption ? requireOption(decision, content.positionOption).key : null;
    changed.push('positionOption');
  }

  if (content.waitingOn !== undefined) {
    decision.waitingOn = content.waitingOn?.trim() || null;

    if (decision.waitingOn) decision.state = 'waiting';
    else if (decision.state === 'waiting') decision.state = 'open';
    changed.push('waitingOn');
  }

  if (content.claudeReply !== undefined) {
    decision.claudeReply = content.claudeReply?.trim() || null;
    changed.push('claudeReply');
  }

  if (content.assumptions !== undefined) {
    decision.assumptions = content.assumptions.map((assumption) => ({
      text:      requireText(assumption.text, 'assumption text'),
      reason:    assumption.reason ?? '',
      confirmed: false,
      pulledOut: false,
    }));
    changed.push('assumptions');
  }

  return changed;
}

/** Marks every point that depends on this one, directly or through others, as waiting for Claude to check it again. */
function markDependentsForRecheck(transaction: Transaction, answeredId: string): string[] {
  const affected: string[] = [];
  const queue = [answeredId];

  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const dependent of transaction.board.decisions) {
      if (!dependent.dependsOn.includes(current) || affected.includes(dependent.id) || dependent.id === answeredId) continue;

      if (dependent.state === 'dropped') continue;
      transaction.touch('decision', dependent.id);
      dependent.awaitingRecheck = answeredId;
      affected.push(dependent.id);
      queue.push(dependent.id);
    }
  }

  return affected;
}

function settleAssumptionsWhenDone(group: Decision): void {
  if (group.assumptions.length === 0 || !group.assumptions.every((assumption) => assumption.confirmed || assumption.pulledOut)) return;
  const confirmed = group.assumptions.filter((assumption) => assumption.confirmed).length;
  const pulledOut = group.assumptions.length - confirmed;
  group.state = 'decided';
  group.outcome = `${confirmed} confirmed${pulledOut ? `, ${pulledOut} pulled out to decide on their own` : ''}`;
}

function requireTexts(values: string[], fieldName: string): string[] {
  if (!Array.isArray(values) || values.some((value) => String(value) !== value)) throw new BoardActionError(`"${fieldName}" must be a list of texts`);

  return values.map((value) => requireText(value, fieldName));
}

function requireOption(decision: Decision, key: string): DecisionOption {
  const option = decision.options.find((candidate) => candidate.key.toLowerCase() === String(key).trim().toLowerCase());

  if (!option) throw new BoardActionError(`${decision.id} has no option ${key}`);

  return option;
}

function requireAssumption(group: Decision, index: number) {
  const assumption = group.assumptions[index];

  if (!assumption) throw new BoardActionError(`There is no working assumption ${index}`);

  return assumption;
}

function nextIdentifier(decisions: Decision[]): string {
  const highest = Math.max(0, ...decisions.map((decision) => Number(/^D(\d+)/.exec(decision.id)?.[1] ?? 0)));

  return `D${highest + 1}`;
}

function describe(decision: Decision): string {
  return `${decision.id} "${decision.title}"`;
}
