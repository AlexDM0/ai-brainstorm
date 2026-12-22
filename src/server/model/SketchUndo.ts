import { mergeSources } from '../../lib/source-lines/SourceLinesInterface.ts';
import type { Sketch, SketchChange } from '../../shared/board.ts';
import type { CodeNames, SketchUndoTransaction } from './@types/SketchActionTypes.ts';
import { SketchContentUtil } from './utils/SketchContentUtil.ts';
import { SketchNameUtil } from './utils/SketchNameUtil.ts';

const REFERENCE_OR_LINE_END = /(\n|[\p{L}\p{M}\p{N}_$]+(?:[^\S\n]*\.[^\S\n]*[\p{L}\p{M}\p{N}_$]+)+)/u;
const LINE_END_PART = '\u0000';

/** An undo takes an action back; it brings no model back that was deleted after the action. */
const DELETED_SINCE = { deletedByMine: 'staysDeleted' } as const;

/** A sketch as it was before and after one of User's actions; null where it did not exist. */
interface SketchImages {
  before: Sketch | null;
  after:  Sketch | null;
}

/** What is needed to take User's action back out of the sketches while keeping what came after it. */
export interface SketchUndoStep {
  images:          Map<string, SketchImages>;
  /** The code names the images are written with; in the order of the sketches, to put a removed one back in its place. */
  codeNamesBefore: CodeNames;
  codeNamesAfter:  CodeNames;
}

export function sketchUndoStepFor(before: Sketch[], after: Sketch[], touchedIds: string[]): SketchUndoStep {
  const images = new Map<string, SketchImages>();

  for (const id of touchedIds) {
    images.set(id, {
      before: before.find((sketch) => sketch.id === id) ?? null,
      after:  after.find((sketch) => sketch.id === id) ?? null,
    });
  }

  return { images, codeNamesBefore: SketchContentUtil.codeNamesOf(before), codeNamesAfter: SketchContentUtil.codeNamesOf(after) };
}

/** Lets typing that continues an undo step end at the newest source. */
export function extendUndoStep(step: SketchUndoStep, sketch: Sketch): void {
  const images = step.images.get(sketch.id);

  if (images) images.after = sketch;
}

/** Takes the action back out of the current sketches; returns the names of those that hold later changes, which stay. */
export function undoSketchStep(transaction: SketchUndoTransaction, step: SketchUndoStep): string[] {
  const namesWithLaterChanges: string[] = [];
  const codeNamesNow = SketchContentUtil.codeNamesOf(transaction.board.sketches);
  const codeNamesRestored = restoredCodeNames(step, transaction.board.sketches, codeNamesNow);

  for (const [id, images] of step.images) {
    const sketches = transaction.board.sketches;
    const current = sketches.find((sketch) => sketch.id === id);
    const before = images.before && SketchContentUtil.withCodeNames(images.before, step.codeNamesBefore, codeNamesNow);
    const after = images.after && SketchContentUtil.withCodeNames(images.after, step.codeNamesAfter, codeNamesNow);

    if (!current) {
      if (images.before && !after) restoreSketch(transaction, step, SketchContentUtil.withCodeNames(images.before, step.codeNamesBefore, codeNamesRestored), codeNamesRestored);
      else if (before && after) namesWithLaterChanges.push(after.name);
      continue;
    }

    if (!after) continue;
    const isUnchangedSince = SketchContentUtil.isSameContent(current, after);

    if (!isUnchangedSince) namesWithLaterChanges.push(current.name);

    if (images.before && before) {
      const restored = SketchContentUtil.withCodeNames(images.before, step.codeNamesBefore, codeNamesRestored);
      const reverted = withRestoredReferences(revertedSketch(current, before, after), before, restored);
      reverted.codeName = codeNamesRestored.get(id) ?? current.codeName;

      if (SketchContentUtil.isSameContent(reverted, current)) continue;
      transaction.touch('sketch', id);
      Object.assign(current, structuredClone(reverted));
    } else if (isUnchangedSince) {
      transaction.touch('sketch', id);
      transaction.board.sketches = sketches.filter((sketch) => sketch !== current);
    }
  }

  return namesWithLaterChanges;
}

/** The code names after the undo: a renamed sketch gets its old one back, unless it was renamed again or the old one stays taken. */
function restoredCodeNames(step: SketchUndoStep, sketches: Sketch[], codeNamesNow: CodeNames): CodeNames {
  const remaining = sketches.filter((sketch) => !isTakenOut(step, sketch, codeNamesNow));
  const restored = SketchContentUtil.codeNamesOf(remaining);

  for (const [id, { before, after }] of step.images) {
    if (before && after && restored.get(id) === after.codeName) restored.set(id, before.codeName);
  }

  // A sketch that keeps its name of now can hold the old name of a next one, so this goes on until no name is there twice.
  for (let keepsNameOfNow = sketchWithTakenName(restored, codeNamesNow); keepsNameOfNow; keepsNameOfNow = sketchWithTakenName(restored, codeNamesNow)) {
    restored.set(keepsNameOfNow.id, keepsNameOfNow.codeName);
  }

  return restored;
}

/** The undo removes a sketch that the action added, as long as nothing in it has changed since. */
function isTakenOut(step: SketchUndoStep, sketch: Sketch, codeNamesNow: CodeNames): boolean {
  const images = step.images.get(sketch.id);

  return images?.before === null && images.after !== null
    && SketchContentUtil.isSameContent(sketch, SketchContentUtil.withCodeNames(images.after, step.codeNamesAfter, codeNamesNow));
}

/** A sketch whose restored code name another one has too, with the code name it has now. */
function sketchWithTakenName(restored: CodeNames, codeNamesNow: CodeNames): { id: string; codeName: string } | null {
  for (const [id, codeName] of codeNamesNow) {
    const restoredName = restored.get(id);

    if (restoredName === undefined || restoredName === codeName) continue;

    if ([...restored].some(([otherId, otherName]) => otherId !== id && otherName === restoredName)) return { id, codeName };
  }

  return null;
}

function restoreSketch(transaction: SketchUndoTransaction, step: SketchUndoStep, removed: Sketch, codeNames: CodeNames): void {
  const sketches = transaction.board.sketches;
  const previousOrder = [...step.codeNamesBefore.keys()];
  const idsBefore = new Set(previousOrder.slice(0, previousOrder.indexOf(removed.id)));
  const position = sketches.reduce((end, sketch, index) => (idsBefore.has(sketch.id) ? index + 1 : end), 0);
  const others = sketches.map((sketch) => ({ ...sketch, codeName: codeNames.get(sketch.id) ?? sketch.codeName }));
  const codeNameIsTaken = others.some((sketch) => sketch.codeName === removed.codeName);
  const codeName = codeNameIsTaken ? SketchNameUtil.freeCodeName(removed.name, others) : removed.codeName;

  transaction.touch('sketch', removed.id);
  sketches.splice(position, 0, structuredClone({ ...removed, codeName }));
}

function revertedSketch(current: Sketch, before: Sketch, after: Sketch): Sketch {
  return {
    ...current,
    name:    current.name === after.name ? before.name : current.name,
    source:  current.source === after.source ? before.source : mergeSources(after.source, current.source, before.source, DELETED_SINCE),
    changes: revertedChanges(current.changes, before.changes, after.changes),
  };
}

/**
 * Gives back the old code name in the references that the rename changed. `renamed` and `restored` are the same sketch with
 * the new and the old name, so a reference that had the new name before the rename is the same in both, and stays.
 */
function withRestoredReferences(sketch: Sketch, renamed: Sketch, restored: Sketch): Sketch {
  if (SketchContentUtil.isSameContent(renamed, restored)) return sketch;
  const restoredLines = SketchContentUtil.linesOf(restored);
  const restoredByLine = new Map(SketchContentUtil.linesOf(renamed).map((line, index) => [line, restoredLines[index] ?? line]));
  const sourceLines = mergedReferences(renamed.source, sketch.source, restored.source).split('\n');

  // The source comes last: there a reference is known by its place, and the recorded lines have to stay equal to it.
  sketch.source.split('\n').forEach((line, index) => restoredByLine.set(line, sourceLines[index] ?? line));

  return { ...SketchContentUtil.withLines(sketch, (line) => restoredByLine.get(line) ?? line), source: sourceLines.join('\n') };
}

/** Merges reference by reference, so one is also found on a line that changed since. */
function mergedReferences(base: string, mine: string, theirs: string): string {
  const [baseParts, mineParts, theirParts] = [base, mine, theirs].map(partPerLine);

  return mergeSources(baseParts ?? '', mineParts ?? '', theirParts ?? '', DELETED_SINCE).split('\n').join('').replaceAll(LINE_END_PART, '\n');
}

/** Puts each dotted reference, each line end and the text between them on a line of its own. */
function partPerLine(source: string): string {
  return source.split(REFERENCE_OR_LINE_END).filter((part) => part !== '').map((part) => (part === '\n' ? LINE_END_PART : part)).join('\n');
}

/** A change that moved on after the action, such as something said that Claude has modelled since, stays as it is. */
function revertedChanges(current: SketchChange[], before: SketchChange[], after: SketchChange[]): SketchChange[] {
  return current.flatMap((change) => {
    const changeAfter = after.find((candidate) => candidate.id === change.id);

    if (!changeAfter || !Bun.deepEquals(change, changeAfter)) return [change];
    const changeBefore = before.find((candidate) => candidate.id === change.id);

    return changeBefore ? [changeBefore] : [];
  });
}
