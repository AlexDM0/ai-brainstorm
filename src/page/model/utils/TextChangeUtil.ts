import { commonLines } from '../../../lib/source-lines/SourceLinesInterface.ts';

/** One stretch of the text before, and what stands there after. */
export interface TextEdit {
  start: number;
  end:   number;
  text:  string;
}

function linesWithEndings(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

function commonPrefixLength<Item>(first: ArrayLike<Item>, second: ArrayLike<Item>, limit: number): number {
  let length = 0;

  while (length < limit && first[length] === second[length]) length += 1;

  return length;
}

function commonSuffixLength<Item>(first: ArrayLike<Item>, second: ArrayLike<Item>, limit: number): number {
  let length = 0;

  while (length < limit && first[first.length - 1 - length] === second[second.length - 1 - length]) length += 1;

  return length;
}

/** Leaves out the characters both sides of a replaced stretch share, so a caret beside the real change stays put. */
function narrowed(start: number, removed: string, added: string): TextEdit {
  const shorter = Math.min(removed.length, added.length);
  const prefix = commonPrefixLength(removed, added, shorter);
  const suffix = commonSuffixLength(removed, added, shorter - prefix);

  return { start: start + prefix, end: start + removed.length - suffix, text: added.slice(prefix, added.length - suffix) };
}

/** The edits that turn one text into the other, in order, each kept to the lines that differ. */
function editsBetween(before: string, after: string): TextEdit[] {
  const beforeLines = linesWithEndings(before);
  const afterLines = linesWithEndings(after);
  const shorter = Math.min(beforeLines.length, afterLines.length);
  const prefix = commonPrefixLength(beforeLines, afterLines, shorter);
  const suffix = commonSuffixLength(beforeLines, afterLines, shorter - prefix);
  const oldLines = beforeLines.slice(prefix, beforeLines.length - suffix);
  const newLines = afterLines.slice(prefix, afterLines.length - suffix);
  const edits: TextEdit[] = [];
  let offset = beforeLines.slice(0, prefix).join('').length;
  let oldPosition = 0;
  let newPosition = 0;

  for (const [oldIndex, newIndex] of [...commonLines(oldLines, newLines), [oldLines.length, newLines.length] as const]) {
    const removed = oldLines.slice(oldPosition, oldIndex).join('');
    const added = newLines.slice(newPosition, newIndex).join('');

    if (removed || added) edits.push(narrowed(offset, removed, added));
    offset += removed.length + (oldLines[oldIndex]?.length ?? 0);
    oldPosition = oldIndex + 1;
    newPosition = newIndex + 1;
  }

  return edits;
}

/** Where a caret belongs once the edits are made: beside the same characters, also when lines arrive above it. */
function positionAfter(edits: TextEdit[], position: number): number {
  let shift = 0;

  for (const edit of edits) {
    if (position < edit.start) break;
    const insertsLinesAbove = edit.start === edit.end && edit.text.endsWith('\n');

    if (position === edit.start && !insertsLinesAbove) break;

    if (position < edit.end) return edit.start + shift + Math.min(position - edit.start, edit.text.length);
    shift += edit.text.length - (edit.end - edit.start);
  }

  return position + shift;
}

/** Tells how one text became another, so a field can take the change in without losing the caret or its undo history. */
export const TextChangeUtil = { editsBetween, positionAfter } as const;
