import type { LineEdit } from './@types/LineEditTypes.ts';
import { modelBlocks } from './ModelBlocks.ts';

/** A line that one side took from its place and put in again elsewhere in the same model, or elsewhere between the models. */
export interface MovedLine {
  text:            string;
  /** Where the line stands in the base. */
  place:           number;
  deletion:        LineEdit;
  insertion:       LineEdit;
  /** Where the line stands in the lines of `insertion`. */
  lineOfInsertion: number;
}

type LineOfEdit = Pick<MovedLine, 'text' | 'place'> & { edit: LineEdit };

/** Of lines with the same text, the first one deleted belongs to the first one inserted. Whole models that moved are left out. */
export function movedLines(baseLines: readonly string[], edits: readonly LineEdit[]): MovedLine[] {
  const linesInModels = lineNumbersInModels(baseLines);

  const inserted = edits.flatMap((edit) => {
    const linesInNewModels = edit.modelStart === null ? lineNumbersInModels(edit.lines) : new Set<number>();

    return linesOfEdit(edit, edit.lines, 0).filter(({ place }) => !linesInNewModels.has(place));
  });

  const deleted = edits
    .flatMap((edit) => linesOfEdit(edit, baseLines.slice(edit.start, edit.end), edit.start))
    .filter(({ edit, place }) => edit.modelStart !== null || !linesInModels.has(place));

  return deleted.flatMap(({ text, place, edit: deletion }) => {
    const index = inserted.findIndex((line) => line.text === text && line.edit.modelStart === deletion.modelStart);
    const [insertion] = index < 0 ? [] : inserted.splice(index, 1);

    return insertion ? [{ text, place, deletion, insertion: insertion.edit, lineOfInsertion: insertion.place }] : [];
  });
}

/** The same edits, with these lines left where they were. */
export function withoutMoves(edits: readonly LineEdit[], moves: readonly MovedLine[]): LineEdit[] {
  return edits.flatMap((edit) => {
    const linesToLeaveOut = new Set(moves.flatMap(({ insertion, lineOfInsertion }) => (insertion === edit ? [lineOfInsertion] : [])));
    const placesToKeep = moves.flatMap(({ deletion, place }) => (deletion === edit ? [place] : [])).sort((a, b) => a - b);
    const lines = edit.lines.filter((_, index) => !linesToLeaveOut.has(index));
    const starts = [edit.start, ...placesToKeep.map((place) => place + 1)];

    return starts.flatMap((start, index) => {
      const part = { ...edit, start, end: placesToKeep[index] ?? edit.end, lines: index === 0 ? lines : [] };

      return part.end > part.start || part.lines.length > 0 ? [part] : [];
    });
  });
}

function linesOfEdit(edit: LineEdit, lines: readonly string[], firstPlace: number): LineOfEdit[] {
  return lines.flatMap((text, index) => (text.trim() ? [{ text, place: firstPlace + index, edit }] : []));
}

function lineNumbersInModels(lines: readonly string[]): Set<number> {
  return new Set(modelBlocks(lines).flatMap(({ start, end }) => Array.from({ length: end - start }, (_, index) => start + index)));
}
