import { PHASES } from '../../../shared/board.ts';
import { FieldCheckUtil } from '../utils/FieldCheckUtil.ts';

const { text, number, wholeNumber, trueOrFalse, oneOf, absentOr, optional, listOf, objectWith } = FieldCheckUtil;

const revision = optional(wholeNumber);
const optionalText = optional(text);
const optionalFlag = optional(trueOrFalse);
const optionalTexts = optional(listOf(text));

const idea = objectWith({
  id:                text,
  label:             text,
  place:             optional(oneOf(['board', 'arrived', 'outOfScope', 'parked', 'settled'])),
  pinned:            optionalFlag,
  clusterId:         optionalText,
  proposedCutReason: optionalText,
  cutObjection:      optionalText,
  previousLabel:     optionalText,
  rank:              optional(number),
  source:            optionalText,
  reason:            optionalText,
  revision,
});

const link = objectWith({ id: text, kind: oneOf(['buildsOn', 'pullsAgainst', 'alternativeTo']), from: text, to: text, revision });

const cluster = objectWith({ id: text, label: text, folded: optionalFlag, revision });

const review = objectWith({ state: oneOf(['running', 'done']), verdict: optional(oneOf(['holds', 'corrected', 'disputed'])), notes: optionalText, coversRewrite: optionalFlag });

const decision = objectWith({
  id:                text,
  title:             text,
  sourceIdeaIds:     optionalTexts,
  namesBeforeMerges: optionalTexts,
  whyItMatters:      optionalText,
  buildsOn:          optionalText,
  facts:             optional(listOf(objectWith({ text, verified: optionalFlag }))),
  options:           optional(listOf(objectWith({ key: text, label: text }))),
  position:          optionalText,
  positionOptionKey: optionalText,
  flip:              optionalText,
  illustration:      optionalText,
  waitingOn:         optionalText,
  answer:            optional(objectWith({ optionKey: optionalText, text: optionalText })),
  claudeReply:       optionalText,
  outcome:           optionalText,
  awaitingRecheck:   optionalText,
  assumptions:       optional(listOf(objectWith({ text, confirmed: optionalFlag, pulledOut: optionalFlag }))),
  revision,
});

const changedLines = optional(listOf(objectWith({ text, before: listOf(text), inModel: optionalTexts })));

const sketchChange = objectWith({
  id:         text,
  said:       optionalText,
  about:      optionalText,
  state:      oneOf(['waiting', 'proposed', 'kept', 'undone']),
  result:     optionalText,
  added:      changedLines,
  removed:    changedLines,
  modelNames: optionalTexts,
});

const sketch = objectWith({ id: text, name: text, codeName: text, source: text, changes: optional(listOf(sketchChange)), revision, acceptedEditIds: optionalTexts });

const plan = objectWith({
  markdown: text,
  comments: optional(listOf(objectWith({ id: text, blockIndex: optional(number), excerpt: optionalText, text, revision }))),
  review:   optional(review),
  revision,
});

const research = objectWith({
  id:                text,
  question:          text,
  title:             optionalText,
  state:             optional(oneOf(['running', 'done'])),
  askedBy:           optional(oneOf(['owner', 'claude'])),
  summary:           optionalText,
  body:              optionalText,
  sources:           optional(listOf(objectWith({ title: text, url: text }))),
  ideaIds:           optionalTexts,
  namesBeforeMerges: optionalTexts,
  decisionIds:       optionalTexts,
  review:            optional(review),
  revision,
});

const historyEntry = objectWith({ revision, actor: optional(oneOf(['owner', 'claude'])), summary: text, kind: optional(oneOf(['change', 'request'])) });

const removal = objectWith({ kind: oneOf(['idea', 'link', 'cluster', 'decision', 'sketch']), id: text, revision });

/**
 * Earlier versions took any value for the author of an idea or option, the state, kind and dependsOn of a decision, the cases of an
 * option, the source of a fact, the reason of an assumption and the note of a plan. Those stay unchecked here, or a board
 * that holds one would no longer open.
 */
export const checkStoredBoard = objectWith({
  revision:              wholeNumber,
  topic:                 text,
  phase:                 absentOr(oneOf(PHASES)),
  decisionsStarted:      absentOr(trueOrFalse),
  decisionListRequested: absentOr(trueOrFalse),
  planRequested:         optionalFlag,
  planProgress:          optionalText,
  focusDecisionId:       optionalText,
  ideas:                 absentOr(listOf(idea)),
  links:                 absentOr(listOf(link)),
  clusters:              absentOr(listOf(cluster)),
  decisions:             absentOr(listOf(decision)),
  decisionCount:         absentOr(wholeNumber),
  modelStarted:          absentOr(trueOrFalse),
  sketches:              absentOr(listOf(sketch)),
  sketchChangeCount:     absentOr(wholeNumber),
  plan:                  optional(plan),
  planCommentCount:      absentOr(wholeNumber),
  ending:                optionalText,
  research:              absentOr(listOf(research)),
  history:               absentOr(listOf(historyEntry)),
  removals:              absentOr(listOf(removal)),
  forgottenIds:          absentOr(listOf(text)),
  mergedIdeas:           absentOr(listOf(objectWith({ id: text, keptId: text }))),
});
