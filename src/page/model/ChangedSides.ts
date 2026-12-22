import { type Field, type ParsedSketch, parseSketch } from '../../lib/model-language/ModelLanguageInterface.ts';
import { locateAddedLines, revertLines } from '../../lib/source-lines/SourceLinesInterface.ts';
import type { SketchChange } from '../../shared/board.ts';
import { type ChangedFragment, changedFragment } from './ChangedFragment.ts';

/** What a change took out, and what it put in. */
export interface ChangedSides {
  removed: ChangedFragment;
  added:   ChangedFragment;
}

/**
 * The recorded lines are enough, unless they open or close a block around lines that stay: those lines then get another
 * parent, which only the whole source before and after the change can tell.
 */
export function changedSides(change: SketchChange, source: string, parsed: ParsedSketch): ChangedSides {
  const sides = { removed: changedFragment(change.removed), added: changedFragment(change.added) };

  if (blocksAreComplete(sides.removed) && blocksAreComplete(sides.added)) return sides;

  return wholeSides(change, source, parsed) ?? sides;
}

/** The first line of a model may stand alone: a new name or comment there leaves each field in its place. */
function blocksAreComplete({ changedLines, parsed }: ChangedFragment): boolean {
  const modelLines = new Set(parsed.models.map(({ line }) => line));
  let depth = 0;
  let openModels = 0;

  for (const line of changedLines) {
    if (!changedLines.has(line - 1)) [depth, openModels] = [0, 0];

    if (modelLines.has(line)) openModels = 1;

    for (const { kind, text } of parsed.lines[line] ?? []) {
      if (kind !== 'punctuation') continue;

      if (text === '{') depth += 1;
      else if (text === '}') depth -= 1;

      if (depth < 0) return false;
    }

    if (depth > openModels && !changedLines.has(line + 1)) return false;
  }

  return true;
}

/** Null when the source was edited since, so that not every line is found again. */
function wholeSides({ added, removed, modelNames }: SketchChange, source: string, parsed: ParsedSketch): ChangedSides | null {
  const lines = source.split('\n');
  const addedLines = new Set(locateAddedLines(source, added, modelNames));

  if (addedLines.size < added.length) return null;
  const unchangedSource = lines.filter((_, line) => !addedLines.has(line)).join('\n');
  const before = revertLines(unchangedSource, [], removed);
  const removedLines = new Set(locateAddedLines(before, removed));

  if (removedLines.size < removed.length) return null;
  const removedSide = { lines: before.split('\n'), changedLines: removedLines, parsed: parseSketch(before) };
  const addedSide = { lines, changedLines: addedLines, parsed };

  return { removed: withMovedFields(removedSide, addedSide), added: withMovedFields(addedSide, removedSide) };
}

/** A field changed when the other side does not have it in the same place of the same model, whichever of two equal lines was recorded. */
function withMovedFields(side: ChangedFragment, otherSide: ChangedFragment): ChangedFragment {
  const { fields } = side.parsed;
  const changedLines = new Set(side.changedLines);
  const otherModelNames = new Set(otherSide.parsed.models.map(({ name }) => name));
  const otherPlaces = new Set(otherSide.parsed.fields.map((field) => placeOf(field, otherSide)));

  for (const [index, field] of fields.entries()) {
    if (field.modelName === null || !otherModelNames.has(field.modelName)) continue;

    if (otherPlaces.has(placeOf(field, side))) {
      changedLines.delete(field.line);
      continue;
    }

    const endOfOwnLines = Math.min(field.endLine, (fields[index + 1]?.line ?? Infinity) - 1);

    for (let line = field.line; line <= endOfOwnLines; line++) changedLines.add(line);
    changedLines.add(field.line).add(field.endLine);
  }

  return { ...side, changedLines: new Set([...changedLines].sort((a, b) => a - b)) };
}

function placeOf({ modelName, parentPath, line }: Field, { lines }: ChangedFragment): string {
  return JSON.stringify([modelName, parentPath, lines[line]?.trim()]);
}
