import type { LineEdit } from './@types/LineEditTypes.ts';
import type { LineRange } from './ModelBlocks.ts';

/** The lines of `range` with the edits in it, none of which overlap. At one spot an earlier edit in the list comes first. */
export function linesWithEdits(lines: readonly string[], edits: readonly LineEdit[], range: LineRange = { start: 0, end: lines.length }): string[] {
  const edited: string[] = [];
  let position = range.start;

  // At one spot an insertion comes before a replacement, and the end of an unclosed model before what follows it.
  for (const { start, end, lines: newLines } of [...edits].sort((a, b) => a.start - b.start || a.end - b.end || Number(b.modelStart !== null) - Number(a.modelStart !== null))) {
    edited.push(...lines.slice(position, start), ...newLines);
    position = end;
  }

  return [...edited, ...lines.slice(position, range.end)];
}
