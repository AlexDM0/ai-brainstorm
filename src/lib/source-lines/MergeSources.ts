import type { LineEdit } from './@types/LineEditTypes.ts';
import type { AlignedSection } from './AlignedSections.ts';
import { commonLines } from './CommonLines.ts';
import { declaredName } from './DeclaredName.ts';
import { linesWithEdits } from './LinesWithEdits.ts';
import { canStandOutsideModels, hasOnlyWholeModels, type ModelBlock, modelBlocks } from './ModelBlocks.ts';
import { type MovedLine, movedLines, withoutMoves } from './MovedLines.ts';
import { SideOfMerge } from './SideOfMerge.ts';
import { withSpacedModels } from './SpacedModels.ts';

type LineReplacement = Omit<LineEdit, 'modelStart'>;

interface MergeOptions {
  /** What becomes of a model that mine deleted and theirs changed. An undo brings no model back that was deleted since. */
  deletedByMine: 'staysWhenChanged' | 'staysDeleted';
}

const FIELD = /^\s*(?:readonly\s+)?(?<name>[^\s:?]+)\??\s*:/;

/**
 * Three-way by line: both sets of edits to `base`, and `mine` where both changed the same line. Theirs is applied edit by whole edit or
 * not at all. A model that one side deleted and the other side changed stays whole, with the change in it.
 */
export function mergeSources(base: string, mine: string, theirs: string, options: MergeOptions = { deletedByMine: 'staysWhenChanged' }): string {
  if (mine === theirs || theirs === base) return mine;

  if (mine === base) return theirs;

  if (!base.trim() && mine.trim() && theirs.trim()) return `${mine.trimEnd()}\n\n${theirs.trimStart()}`;

  const baseLines = base.split('\n');
  const [myLines, theirLines] = [mine.split('\n'), theirs.split('\n')];
  const mySide = sideOfMerge(baseLines, myLines);
  const theirSide = sideOfMerge(baseLines, theirLines);
  settleModels(baseLines, mySide, theirSide, options);

  const mergedLines = () => linesWithEdits(baseLines, compatibleEdits(baseLines, mySide.edits, theirSide.edits));

  // Halfway a typed bracket nobody can tell where a model ends, so there the lines stay as the merge puts them.
  if (![baseLines, myLines, theirLines].every((lines) => hasOnlyWholeModels(lines))) return mergedLines().join('\n');
  dropEditsThatDoNotFit(baseLines, mySide, theirSide);

  return withSpacedModels(baseLines, [myLines, theirLines], mergedLines()).join('\n');
}

function compatibleEdits(baseLines: readonly string[], mine: readonly LineEdit[], theirs: readonly LineEdit[]): LineEdit[] {
  // Only mine is split by line: their edit has to stay whole, or a model gets deleted around something that mine added to it.
  const allMyEdits = mine.flatMap(splitByLine);
  const allTheirEdits = theirs.flatMap((theirEdit) => cutAtBlankLines(baseLines, theirEdit));
  const theirEdits = allTheirEdits.filter((theirEdit) => !allMyEdits.some((myEdit) => overlap(myEdit, theirEdit) || beginsWithInsertion(myEdit, theirEdit)));
  const refusedMoves = movedLines(baseLines, allTheirEdits).filter((move) => isHalfRefused(move, allMyEdits, theirEdits));

  if (refusedMoves.length > 0) return compatibleEdits(baseLines, mine, withoutMoves(allTheirEdits, refusedMoves));
  const myEdits = allMyEdits.filter((myEdit) => !theirEdits.some((theirEdit) => beginsWithInsertion(theirEdit, myEdit)));

  return [...myEdits, ...theirEdits];
}

/** What mine did with the blank lines around the comment of a model is no reason to keep that comment where they moved or deleted the model. */
function cutAtBlankLines(baseLines: readonly string[], edit: LineEdit): LineEdit[] {
  const deleted = baseLines.slice(edit.start, edit.end);

  if (edit.lines.length > 0 || !deleted.every(canStandOutsideModels) || deleted.every((line) => !line.trim())) return [edit];
  const cuts = deleted.flatMap((line, index) => (line.trim() ? [] : [edit.start + index, edit.start + index + 1]));
  const bounds = [...new Set([edit.start, ...cuts, edit.end])];

  return bounds.slice(1).map((end, index) => ({ ...edit, start: bounds[index] ?? edit.start, end }));
}

/** Only one half of their move would be applied, so the line would be lost, or be there twice. A line that mine only deleted stays where they moved it. */
function isHalfRefused({ text, place, deletion, insertion, lineOfInsertion }: MovedLine, myEdits: LineEdit[], theirEdits: LineEdit[]): boolean {
  const isMovedByMineToo = myEdits.some((myEdit) => beginsWithInsertion(myEdit, insertion) || (beginsWithInsertion(insertion, myEdit) && lineOfInsertion < myEdit.lines.length));

  if (isMovedByMineToo) return false;
  const isDeleted = theirEdits.includes(deletion);

  if (!theirEdits.includes(insertion)) return isDeleted;
  const isUntouchedByMine = !myEdits.some(({ start, end }) => start <= place && place < end);
  const isElsewhereInMine = myEdits.some(({ lines, modelStart }) => modelStart === insertion.modelStart && lines.some((line) => subjectOf(line) === subjectOf(text)));

  return !isDeleted && (isUntouchedByMine || isElsewhereInMine);
}

/** When one side turns a block into a single line, the fields that the other side put in it have no model to be in: then mine wins the whole model. */
function dropEditsThatDoNotFit(baseLines: string[], mySide: SideOfMerge, theirSide: SideOfMerge): void {
  for (const model of modelBlocks(baseLines)) {
    const [myEdits, theirEdits] = [mySide.editsIn(model), theirSide.editsIn(model)];

    if (myEdits.length === 0 || theirEdits.length === 0) continue;

    if (!hasOnlyWholeModels(linesWithEdits(baseLines, compatibleEdits(baseLines, myEdits, theirEdits), model))) theirSide.dropEditsIn(model);
  }
}

/** Decides for each model that a side deleted or moved if it stays, where, and with what in it. Without this, its new lines would end up outside a model. */
function settleModels(baseLines: string[], mySide: SideOfMerge, theirSide: SideOfMerge, { deletedByMine }: MergeOptions): void {
  const models = modelBlocks(baseLines);
  const linesInBase = (model: ModelBlock) => baseLines.slice(model.start, model.end).join('\n');

  for (const model of models) {
    const isMineInPlace = mySide.hasInPlace(model);
    const isTheirsInPlace = theirSide.hasInPlace(model);

    if (isMineInPlace && isTheirsInPlace) continue;
    const [myLines, theirLines] = [mySide.linesOf(model), theirSide.linesOf(model)];

    if (!myLines || !theirLines) {
      const [deletingSide, otherSide, otherLines] = myLines ? [theirSide, mySide, myLines] : [mySide, theirSide, theirLines];
      const isChanged = otherLines !== null && otherLines.join('\n') !== linesInBase(model);
      const stays = isChanged && (deletingSide === theirSide || deletedByMine === 'staysWhenChanged');

      if (!stays) {
        otherSide.dropEditsIn(model);
        otherSide.replaceMoved(model, null);
      } else if (otherSide.hasInPlace(model)) deletingSide.keepInPlace(model, models);
      continue;
    }

    const merged = mergeSources(linesInBase(model), myLines.join('\n'), theirLines.join('\n')).split('\n');
    const [movingSide, otherSide] = isMineInPlace ? [theirSide, mySide] : [mySide, theirSide];
    movingSide.replaceMoved(model, merged);
    otherSide.dropEditsIn(model);
    otherSide.replaceMoved(model, null);
  }

  mySide.cutDeletions(models);
  theirSide.cutDeletions(models);
}

function sideOfMerge(base: string[], other: string[]): SideOfMerge {
  const editsOf = ({ beforeStart, beforeEnd, afterStart, afterEnd, isModel }: AlignedSection) =>
    stretchesBetween(base.slice(beforeStart, beforeEnd), other.slice(afterStart, afterEnd))
      .flatMap(({ start, end, lines }) => editsWithin(beforeStart + start, base.slice(beforeStart + start, beforeStart + end), lines))
      .map((edit) => ({ ...edit, modelStart: isModel ? beforeStart : null }));

  return new SideOfMerge(base, other, editsOf);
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
