import { alignedSections } from './AlignedSections.ts';
import { commonLines } from './CommonLines.ts';
import { modelBlocks } from './ModelBlocks.ts';

/**
 * The lines that both sources have, in the same model, as pairs of indexes. Apart from the lines of a whole model that is gone, a line
 * that is only in `before` never has its own text as the next pair: revertLines counts on that to see that a line is back already.
 */
export function unchangedLines(before: readonly string[], after: readonly string[]): [beforeIndex: number, afterIndex: number][] {
  const pairs = alignedSections(before, after).flatMap(({ beforeStart, beforeEnd, afterStart, afterEnd }) =>
    commonLines(before.slice(beforeStart, beforeEnd), after.slice(afterStart, afterEnd)).map(([beforeIndex, afterIndex]) => [beforeStart + beforeIndex, afterStart + afterIndex] as const));

  const closedModels = new Map(modelBlocks(before).flatMap((model) => (model.isClosed ? [[model.start, model]] : [])));
  let previous = -1;

  return pairs.map(([pairedIndex, afterIndex]) => {
    let beforeIndex = previous + 1;

    while (beforeIndex < pairedIndex && before[beforeIndex] !== after[afterIndex]) {
      const model = closedModels.get(beforeIndex);

      beforeIndex = model && model.end <= pairedIndex ? model.end : beforeIndex + 1;
    }

    previous = beforeIndex;

    return [beforeIndex, afterIndex];
  });
}
