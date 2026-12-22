import type { Action } from '../../../shared/board.ts';
import type { FieldProblem, JsonValue } from '../@types/FieldCheckTypes.ts';
import { type FieldCheck, FieldCheckUtil } from '../utils/FieldCheckUtil.ts';

const { text, number, trueOrFalse, oneOf, absentOr, optional, listOf, objectWith } = FieldCheckUtil;

const optionalText = optional(text);
const optionalTexts = optional(listOf(text));
const optionalFlag = optional(trueOrFalse);
const author = optional(oneOf(['owner', 'claude']));

/** An update leaves out what it does not change, so here a null is no way to say "nothing". */
const decisionContent = {
  title:          optionalText,
  sources:        absentOr(listOf(text)),
  whyItMatters:   absentOr(text),
  buildsOn:       absentOr(text),
  dependsOn:      absentOr(listOf(text)),
  facts:          absentOr(listOf(objectWith({ text: optionalText, source: optionalText, verified: optionalFlag }))),
  options:        absentOr(listOf(objectWith({ key: optionalText, label: optionalText, author, caseFor: optionalText, caseAgainst: optionalText, leadsTo: optionalText }))),
  position:       absentOr(text),
  positionOption: optionalText,
  flip:           absentOr(text),
  illustration:   absentOr(text),
  waitingOn:      optionalText,
  claudeReply:    optionalText,
  assumptions:    absentOr(listOf(objectWith({ text: optionalText, reason: optionalText }))),
};

const oneDecision = { decision: optionalText };
const oneAssumption = { index: optional(number), text: optionalText };

/**
 * The fields that must have a certain type. A missing or empty text, a reference to nothing, and a kind, place, phase, state
 * or verdict that does not exist are not here: the action itself refuses those, in words of its own.
 */
const FIELD_CHECKS: Record<Action['type'], Record<string, FieldCheck>> = {
  setTopic:            { topic: optionalText },
  addIdea:             { label: optionalText, author, buildsOn: optionalTexts, pullsAgainst: optionalTexts, cluster: optionalText, source: optionalText, reason: optionalText },
  link:                { from: optionalText, to: optionalText },
  rankPossibilities:   { ideas: optionalTexts },
  describeIdea:        { idea: optionalText, source: absentOr(text), reason: absentOr(text) },
  unlink:              { from: optionalText, to: optionalText },
  move:                { idea: optionalText },
  pin:                 { idea: optionalText, pinned: optionalFlag },
  rename:              { idea: optionalText, label: optionalText },
  merge:               { keep: optionalText, absorb: optionalText },
  proposeCut:          { idea: optionalText, reason: optionalText },
  answerProposedCut:   { idea: optionalText, accept: optionalFlag },
  setCutObjection:     { idea: optionalText, reason: optionalText },
  cluster:             { label: optionalText, ideas: optionalTexts },
  foldCluster:         { cluster: optionalText, folded: optionalFlag },
  removeCluster:       { cluster: optionalText },
  removeIdea:          { idea: optionalText },
  setPhase:            {},
  proposeDecisions:    { decisions: optional(listOf(objectWith(decisionContent))) },
  addDecision:         decisionContent,
  updateDecision:      { ...oneDecision, ...decisionContent },
  dropDecision:        oneDecision,
  removeDecision:      oneDecision,
  confirmCurrent:      { decisions: optionalTexts },
  startDeciding:       {},
  requestDecisionList: {},
  startModelling:      {},
  addSketch:           {},
  renameSketch:        {},
  duplicateSketch:     {},
  removeSketch:        {},
  editSketch:          { follows: absentOr(listOf(text)), replaces: absentOr(listOf(text)) },
  sayAboutSketch:      {},
  proposeSketchChange: {},
  keepSketchChange:    {},
  undoSketchChange:    {},
  requestPlan:         {},
  setPlanProgress:     { step: optionalText },
  commentOnPlan:       { blockIndex: optional(number), excerpt: optionalText, text: optionalText },
  resolvePlanComment:  { comment: optionalText },
  focusDecision:       oneDecision,
  answerDecision:      { ...oneDecision, option: optionalText, text: optionalText },
  decide:              { ...oneDecision, outcome: optionalText, option: optionalText },
  parkDecision:        oneDecision,
  reopenDecision:      oneDecision,
  confirmAssumptions:  { assumptions: optional(listOf(objectWith(oneAssumption))) },
  pullOutAssumption:   oneAssumption,
  setPlan:             { markdown: optionalText, updatedNote: optionalText },
  endSession:          { choice: optionalText },
  requestResearch:     { idea: optionalText, question: optionalText },
  addResearch:         { question: optionalText, title: optionalText, ideas: optionalTexts, decisions: optionalTexts },
  completeResearch:    { research: optionalText, summary: optionalText, title: optionalText, body: optionalText, sources: optional(listOf(objectWith({ title: optionalText, url: optionalText }))) },
  attachResearch:      { research: optionalText, ideas: optionalTexts, decisions: optionalTexts },
  startReview:         { target: optionalText },
  completeReview:      { target: optionalText, notes: optionalText },
};

const CHECK_BY_TYPE = new Map(Object.entries(FIELD_CHECKS).map(([type, fields]) => [type, objectWith(fields)]));

/** Null when each field can be used, and for an action that does not exist: the store refuses that one. */
export function problemInAction(action: { [field: string]: JsonValue }): FieldProblem | null {
  const type = Object.hasOwn(action, 'type') ? action.type : undefined;

  return CHECK_BY_TYPE.get(String(type))?.(action, '') ?? null;
}
