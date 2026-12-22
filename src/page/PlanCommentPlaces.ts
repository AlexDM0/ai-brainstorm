import type { PlanComment } from '../shared/board.ts';

export const EXCERPT_CHARACTERS = 160;

export interface PlacedPlanComment {
  comment:    PlanComment;
  /** None when no block of the plan holds the commented text any more. */
  blockIndex: number | null;
}

/** The start of a block's text, which a comment on it keeps. */
export function excerptOf(blockText: string): string {
  return blockText.trim().slice(0, EXCERPT_CHARACTERS).trim();
}

/** Where each comment belongs in a plan that Claude can have rewritten: at its text, and of two such blocks at the nearest to where it was. */
export function planCommentPlaces(comments: PlanComment[], blockTexts: string[]): PlacedPlanComment[] {
  return comments.map((comment) => ({ comment, blockIndex: placeOf(comment, blockTexts) }));
}

function placeOf({ excerpt, blockIndex }: PlanComment, blockTexts: string[]): number | null {
  const wanted = onOneLine(excerpt);
  const endsInsideWord = excerpt.length === EXCERPT_CHARACTERS;
  const positions = blockTexts.map((blockText) => positionIn(onOneLine(blockText), wanted, endsInsideWord));

  const candidates = [
    blockTexts.flatMap((blockText, index) => (onOneLine(excerptOf(blockText)) === wanted ? [index] : [])),
    positions.flatMap((position, index) => (position === 0 ? [index] : [])),
    positions.flatMap((position, index) => (position > 0 ? [index] : [])),
  ].find((indexes) => indexes.length > 0) ?? [];

  return candidates.sort((a, b) => Math.abs(a - blockIndex) - Math.abs(b - blockIndex))[0] ?? null;
}

function onOneLine(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

/** Where the wanted text starts as whole words, or -1. */
function positionIn(text: string, wanted: string, endsInsideWord: boolean): number {
  let position = text.indexOf(wanted);

  while (position >= 0 && (joinsWord(text, position) || (!endsInsideWord && joinsWord(text, position + wanted.length)))) {
    position = text.indexOf(wanted, position + 1);
  }

  return position;
}

function joinsWord(text: string, position: number): boolean {
  return /^[\p{L}\p{N}]{2}$/u.test(text.slice(Math.max(0, position - 1), position + 1));
}
