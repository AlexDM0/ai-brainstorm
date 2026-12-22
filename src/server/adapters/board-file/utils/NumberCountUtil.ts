import type { StoredBoard } from '../@types/BoardFileTypes.ts';

/** A number of more digits was made by hand, and counting on from it would soon leave the whole numbers. */
const DECISION_ID = /^D(\d{1,6})(?!\d)/;
const COMMENT_ID = /^C(\d{1,6})(?!\d)/;

/**
 * The places where the server itself names decisions. They are tied to the start or the end of a sentence, since in between
 * comes what people wrote, and that can hold something like "added D300" too.
 */
const DECISIONS_IN_SENTENCE = [
  /^(?:undid: )?(?:added|updated|dropped|focused|answered|checked|decided|removed|parked|reopened) ((?:A|D\d{1,6})(?:, (?:A|D\d{1,6}))*)(?=[ :])/,
  /^answered .*[")]; may affect ((?:A|D\d{1,6})(?:, (?:A|D\d{1,6}))*)$/s,
  /^reopened .*"; to check: ((?:A|D\d{1,6})(?:, (?:A|D\d{1,6}))*)$/s,
];

const PROPOSED_LIST = /^(?:undid: )?proposed (\d{1,6}) decision points /;
const DECISION_IN_LIST = /(?:: |; )D(\d{1,6}) "/g;
const COMMENT_IN_SENTENCE = /^(?:commented on the plan \(|resolved plan comment )C(\d{1,6})(?=\) at |$)/;

function numberIn(text: string, pattern: RegExp): number {
  return Number(pattern.exec(text)?.[1] ?? 0);
}

function decisionNumbersIn(sentence: string): number[] {
  const named = DECISIONS_IN_SENTENCE.flatMap((pattern) => pattern.exec(sentence)?.[1]?.match(/\d+/g) ?? []).map(Number);
  const proposedCount = numberIn(sentence, PROPOSED_LIST);
  const listed = [...sentence.matchAll(DECISION_IN_LIST)].map((match) => Number(match[1]));

  // Before the numbers were counted a list began at 1, so a higher number than it has points comes from a title.
  return [...named, ...listed.filter((number) => number <= proposedCount)];
}

function sentencesIn(stored: StoredBoard): string[] {
  return (stored.history ?? []).map((entry) => entry.summary);
}

function decisionCount(stored: StoredBoard): number {
  const removedIds = (stored.removals ?? []).filter((removal) => removal.kind === 'decision').map((removal) => removal.id);
  const ids = [...(stored.decisions ?? []).map((decision) => decision.id), ...removedIds];
  const counted = stored.decisionCount === undefined ? sentencesIn(stored).flatMap(decisionNumbersIn) : [stored.decisionCount];

  return Math.max(0, ...counted, ...ids.map((id) => numberIn(id, DECISION_ID)));
}

function planCommentCount(stored: StoredBoard): number {
  const ids = (stored.plan?.comments ?? []).map((comment) => comment.id);
  const counted = stored.planCommentCount === undefined ? sentencesIn(stored).map((sentence) => numberIn(sentence, COMMENT_IN_SENTENCE)) : [stored.planCommentCount];

  return Math.max(0, ...counted, ...ids.map((id) => numberIn(id, COMMENT_ID)));
}

/** How many numbers were given out: as counted in the file, or the highest one that an uncounted file still tells about. */
export const NumberCountUtil = { decisionCount, planCommentCount } as const;
