import type { Decision, DecisionContent, DecisionKind, DecisionOption } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { requireText } from '../transaction/RequireText.ts';
import { DecisionUtil } from './utils/DecisionUtil.ts';

export const ASSUMPTIONS_DECISION_ID = 'A';

const DECISION_KINDS: DecisionKind[] = ['redLine', 'contested', 'assumptions', 'raised'];
const TEXT_FIELDS = ['whyItMatters', 'buildsOn', 'position', 'flip', 'illustration'] as const;

export function createDecision(transaction: BoardTransaction, identifier: string, content: DecisionContent, state: Decision['state']): Decision {
  if (content.kind !== undefined) requireKnownKind(content.kind);

  const decision: Decision = {
    id:                identifier,
    title:             titleFor(identifier, content.title),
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
  fillInDecision(transaction, decision, content);

  return decision;
}

/** Copies the fields that are present and names them, for the history line. */
export function fillInDecision(transaction: BoardTransaction, decision: Decision, content: DecisionContent): string[] {
  const changed: string[] = [];

  if (content.title !== undefined) {
    decision.title = titleFor(decision.id, content.title);
    changed.push('title');
  }

  if (content.kind !== undefined) {
    requireKnownKind(content.kind);
    requireKindOfPoint(decision.id, content.kind);
    decision.kind = content.kind;
    changed.push('kind');
  }

  if (content.sources !== undefined) {
    decision.sourceIdeaIds = content.sources.map((reference) => transaction.idea(reference).id);
    changed.push('sources');
  }

  for (const field of TEXT_FIELDS) {
    if (content[field] === undefined) continue;
    decision[field] = String(content[field]).trim();
    changed.push(field);
  }

  if (content.dependsOn !== undefined) {
    decision.dependsOn = dependencyIdsFor(transaction, decision, content.dependsOn);
    changed.push('dependsOn');
  }

  if (content.facts !== undefined) {
    decision.facts = content.facts.map((fact) => ({ text: requireText(fact.text, 'fact text'), source: fact.source ?? '', verified: Boolean(fact.verified) }));
    changed.push('facts');
  }

  if (content.options !== undefined) {
    decision.options = content.options.map((option, index): DecisionOption => ({
      key:         (option.key?.trim() || String.fromCharCode(65 + index)).toUpperCase(),
      label:       requireText(option.label, 'option label'),
      author:      option.author ?? 'claude',
      caseFor:     option.caseFor ?? '',
      caseAgainst: option.caseAgainst ?? '',
      leadsTo:     option.leadsTo ?? '',
    }));
    requireUniqueKeys(decision);
    changed.push('options');

    if (clearChoicesOfMissingOptions(decision)) changed.push('answer cleared');
  }

  if (content.positionOption !== undefined) {
    decision.positionOptionKey = content.positionOption ? DecisionUtil.requireOption(decision, content.positionOption).key : null;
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

    if (decision.id === ASSUMPTIONS_DECISION_ID && decision.state === 'decided') decision.state = 'open';
    changed.push('assumptions');
  }

  return changed;
}

/** The ids as the board writes them, each once. */
export function dependencyIdsFor(transaction: BoardTransaction, { id }: Decision, references: string[]): string[] {
  const dependencyIds = references.map((reference) => {
    // A point that is being added is not on the board yet.
    if (reference.trim().toLowerCase() === id.toLowerCase()) throw new BoardActionError(`${id} cannot depend on itself`);
    const dependency = transaction.findDecision(reference);

    if (!dependency) throw new BoardActionError(`${id} cannot depend on ${reference}, which is not on the board`);

    return dependency.id;
  });

  return [...new Set(dependencyIds)];
}

/** The working assumptions are settled one by one, so each of them is open again too. */
export function clearOutcome(decision: Decision): void {
  decision.outcome = null;

  for (const assumption of decision.assumptions) {
    assumption.confirmed = false;
    assumption.pulledOut = false;
  }
}

/** Tells if the answer went: an answered point then waits for another one. */
function clearChoicesOfMissingOptions(decision: Decision): boolean {
  const { answer, positionOptionKey } = decision;

  if (positionOptionKey) decision.positionOptionKey = DecisionUtil.findOption(decision, positionOptionKey)?.key ?? null;

  if (!answer?.optionKey) return false;
  const option = DecisionUtil.findOption(decision, answer.optionKey);
  decision.answer = option ? { ...answer, optionKey: option.key } : null;

  if (option) return false;

  if (decision.state === 'answered') decision.state = 'open';

  return true;
}

function requireUniqueKeys({ id, options }: Decision): void {
  const keys = options.map(({ key }) => key);
  const repeated = keys.find((key, index) => keys.indexOf(key) !== index);

  if (repeated !== undefined) throw new BoardActionError(`${id} has more than one option ${repeated}`);
}

function titleFor(identifier: string, title: string | null | undefined): string {
  return identifier === ASSUMPTIONS_DECISION_ID ? title?.trim() || 'Working assumptions' : requireText(title, 'title');
}

function requireKindOfPoint(identifier: string, kind: DecisionKind): void {
  const isGroup = identifier === ASSUMPTIONS_DECISION_ID;

  if (isGroup === (kind === 'assumptions')) return;
  throw new BoardActionError(isGroup ? `${identifier} holds the working assumptions, so its kind stays "assumptions"` : `${identifier} cannot be of the kind "assumptions": that is the group ${ASSUMPTIONS_DECISION_ID} alone`);
}

function requireKnownKind(kind: DecisionKind): void {
  if (!DECISION_KINDS.includes(kind)) throw new BoardActionError(`Unknown decision kind "${kind}"`);
}
