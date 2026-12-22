import { commonLines } from './CommonLines.ts';
import type { ModelBlock } from './ModelBlocks.ts';

export type ModelPair = [before: ModelBlock, after: ModelBlock];

/** One shared line proves nothing: nearly every model has an `id`. */
const REQUIRED_LINES_IN_RENAMED_MODEL = 2;
const SHARE_TO_EXCEED = 0.5;

/**
 * The models that are the same one in both sources, in an order that both have: of models that changed places, those that share
 * the most lines stay. A model with a new name is the old one only when the old name is gone and most of its fields are still there,
 * or when it is the only one that is the same but for its name.
 */
export function pairedModels(beforeLines: readonly string[], afterLines: readonly string[], beforeModels: ModelBlock[], afterModels: ModelBlock[]): ModelPair[] {
  const beforeNames = new Set(beforeModels.map(({ name }) => name));
  const afterNames = new Set(afterModels.map(({ name }) => name));
  const goneTexts = beforeModels.flatMap((model) => (afterNames.has(model.name) ? [] : [textWithoutName(beforeLines, model)]));
  const newTexts = afterModels.flatMap((model) => (beforeNames.has(model.name) ? [] : [textWithoutName(afterLines, model)]));

  const isOnlyRenamed = (before: ModelBlock, after: ModelBlock) => {
    const text = textWithoutName(beforeLines, before);

    return text === textWithoutName(afterLines, after) && [goneTexts, newTexts].every((texts) => texts.filter((other) => other === text).length === 1);
  };

  const scores = beforeModels.map((before) => afterModels.map((after) => {
    const isRenamed = !afterNames.has(before.name) && !beforeNames.has(after.name);

    if (before.name !== after.name && !isRenamed) return 0;
    const bodyBefore = bodyOf(beforeLines, before);
    const bodyAfter = bodyOf(afterLines, after);
    const shared = commonLines(bodyBefore, bodyAfter).length;

    // More than all renamed models together can score, so that a name always counts before a resemblance.
    if (!isRenamed) return (shared + 1) * (beforeLines.length + 1);

    if (isOnlyRenamed(before, after)) return Math.max(shared, 1);

    return shared >= REQUIRED_LINES_IN_RENAMED_MODEL && shared > Math.max(bodyBefore.length, bodyAfter.length) * SHARE_TO_EXCEED ? shared : 0;
  }));

  return bestPairs(beforeModels, afterModels, (beforeIndex, afterIndex) => scores[beforeIndex]?.[afterIndex] ?? 0);
}

function bestPairs(beforeModels: ModelBlock[], afterModels: ModelBlock[], scoreOf: (beforeIndex: number, afterIndex: number) => number): ModelPair[] {
  const width = afterModels.length + 1;
  const totals = new Uint32Array((beforeModels.length + 1) * width);
  const totalFrom = (beforeIndex: number, afterIndex: number) => totals[beforeIndex * width + afterIndex] ?? 0;

  const totalWithPair = (beforeIndex: number, afterIndex: number) => {
    const score = scoreOf(beforeIndex, afterIndex);

    return score === 0 ? 0 : score + totalFrom(beforeIndex + 1, afterIndex + 1);
  };

  for (let i = beforeModels.length - 1; i >= 0; i--) {
    for (let j = afterModels.length - 1; j >= 0; j--) {
      totals[i * width + j] = Math.max(totalWithPair(i, j), totalFrom(i + 1, j), totalFrom(i, j + 1));
    }
  }

  const pairs: ModelPair[] = [];
  let beforeIndex = 0;
  let afterIndex = 0;

  while (totalFrom(beforeIndex, afterIndex) > 0) {
    const total = totalFrom(beforeIndex, afterIndex);
    const before = beforeModels[beforeIndex];
    const after = afterModels[afterIndex];

    if (before && after && totalWithPair(beforeIndex, afterIndex) === total) {
      pairs.push([before, after]);
      beforeIndex++;
      afterIndex++;
    } else if (totalFrom(beforeIndex, afterIndex + 1) === total) afterIndex++;
    else beforeIndex++;
  }

  return pairs;
}

function textWithoutName(lines: readonly string[], { name, start, end }: ModelBlock): string {
  return lines.slice(start, end).join('\n').split(/([\p{L}\p{M}\p{N}_$]+)/u).filter((word) => word !== name).join('');
}

/** What the model says, without its first line and the lines that hold only brackets. */
function bodyOf(lines: readonly string[], { start, end }: ModelBlock): string[] {
  return lines.slice(start + 1, end).filter((line) => /[\p{L}\p{N}]/u.test(line));
}
