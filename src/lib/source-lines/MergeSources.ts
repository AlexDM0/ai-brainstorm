import { alignedSections } from './AlignedSections.ts';
import { commonLines } from './CommonLines.ts';
import { declaredName } from './DeclaredName.ts';

/** Replaces the lines from `start` up to `end`: an insertion when those are the same, a deletion when `lines` is empty. */
interface LineEdit {
  start:         number;
  end:           number;
  lines:         string[];
  isWithinModel: boolean;
}

type LineReplacement = Omit<LineEdit, 'isWithinModel'>;

const FIELD = /^\s*(?:readonly\s+)?(?<name>[^\s:?]+)\??\s*:/;

/** Three-way by line: both sets of edits to `base`, and `mine` where both changed the same line. Theirs is applied edit by whole edit or not at all. */
export function mergeSources(base: string, mine: string, theirs: string): string {
  if (mine === theirs || theirs === base) return mine;

  if (mine === base) return theirs;

  if (!base.trim() && mine.trim() && theirs.trim()) return `${mine.trimEnd()}\n\n${theirs.trimStart()}`;

  const baseLines = base.split('\n');
  // Only mine is split: their edit has to stay whole, or a model gets deleted around something that mine added to it.
  const allMyEdits = editsBetween(baseLines, mine.split('\n')).flatMap(splitByLine);
  const theirEdits = editsBetween(baseLines, theirs.split('\n')).filter((theirEdit) => !allMyEdits.some((myEdit) => overlap(myEdit, theirEdit) || beginsWithInsertion(myEdit, theirEdit)));
  const myEdits = allMyEdits.filter((myEdit) => !theirEdits.some((theirEdit) => beginsWithInsertion(theirEdit, myEdit)));
  const merged: string[] = [];
  let position = 0;

  // The sort is stable: at one spot an insertion comes before a replacement, the end of an unclosed model before what follows it, and mine before theirs.
  for (const { start, end, lines } of [...myEdits, ...theirEdits].sort((a, b) => a.start - b.start || a.end - b.end || Number(b.isWithinModel) - Number(a.isWithinModel))) {
    merged.push(...baseLines.slice(position, start), ...lines);
    position = end;
  }

  return [...merged, ...baseLines.slice(position)].join('\n');
}

function editsBetween(base: string[], other: string[]): LineEdit[] {
  return alignedSections(base, other).flatMap(({ beforeStart, beforeEnd, afterStart, afterEnd, isModel }) =>
    stretchesBetween(base.slice(beforeStart, beforeEnd), other.slice(afterStart, afterEnd))
      .flatMap(({ start, end, lines }) => editsWithin(beforeStart + start, base.slice(beforeStart + start, beforeStart + end), lines))
      .map((edit) => ({ ...edit, isWithinModel: isModel })));
}

/** Tells an edited line from added and deleted ones: it has the same subject, or as many lines went as came. */
function editsWithin(start: number, removed: string[], added: string[]): LineReplacement[] {
  const removedSubjects = removed.map(subjectOf);
  const addedSubjects = added.map(subjectOf);
  const edits: LineReplacement[] = [];
  let removedStart = 0;
  let addedStart = 0;

  for (const [removedEnd, addedEnd] of [...commonLines(removedSubjects, addedSubjects), [removed.length, added.length] as const]) {
    const lines = added.slice(addedStart, addedEnd);
    const from = start + removedStart;
    const to = start + removedEnd;

    if (lines.length === to - from) edits.push(...lines.map((line, index) => ({ start: from + index, end: from + index + 1, lines: [line] })));
    else edits.push({ start: from, end: to, lines });

    const editedLine = added[addedEnd];

    if (editedLine !== undefined) edits.push({ start: to, end: to + 1, lines: [editedLine] });
    removedStart = removedEnd + 1;
    addedStart = addedEnd + 1;
  }

  return edits;
}

/** The stretches of `base` between the common lines, with what `other` has there. */
function stretchesBetween(base: string[], other: string[]): LineReplacement[] {
  const stretches: LineReplacement[] = [];
  let start = 0;
  let otherStart = 0;

  for (const [end, otherEnd] of [...commonLines(base, other), [base.length, other.length] as const]) {
    if (end > start || otherEnd > otherStart) stretches.push({ start, end, lines: other.slice(otherStart, otherEnd) });
    start = end + 1;
    otherStart = otherEnd + 1;
  }

  return stretches;
}

/** What a line is about, whatever it says of it: the start of the model, whose name can change, or the field it describes. */
function subjectOf(line: string): string {
  const field = FIELD.exec(line)?.groups?.name;

  if (declaredName(line) !== null) return 'model';

  return field === undefined ? line : `field ${field}`;
}

/** The same edit as one per replaced line, so that a line inserted between those does not overlap it. */
function splitByLine(edit: LineEdit): LineEdit[] {
  if (edit.end - edit.start <= 1) return [edit];

  return Array.from({ length: edit.end - edit.start }, (_, index) => ({ ...edit, start: edit.start + index, end: edit.start + index + 1, lines: index ? [] : edit.lines }));
}

/** An insertion overlaps only an edit of the lines on both sides of it. */
function overlap(first: LineEdit, second: LineEdit): boolean {
  return first.start < second.end && second.start < first.end;
}

/** Both insert at the same spot, and `longer` begins with all of `shorter`: the same insertion, seen at two moments. */
function beginsWithInsertion(longer: LineEdit, shorter: LineEdit): boolean {
  const insertAtSameSpot = longer.start === longer.end && shorter.start === shorter.end && longer.start === shorter.start;

  return insertAtSameSpot && shorter.lines.length <= longer.lines.length && shorter.lines.every((line, index) => longer.lines[index] === line);
}
