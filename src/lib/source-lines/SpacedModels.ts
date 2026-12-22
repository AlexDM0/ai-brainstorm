import { type LineRange, modelBlocks } from './ModelBlocks.ts';
import { pairedModels } from './PairedModels.ts';

/** A model, or a line between the models that is not blank. */
interface Part extends LineRange {
  /** The model by its name in the base, or the text of the line. A merge can have a name from either side. */
  keys:       string[];
  isModel:    boolean;
  /** Up to the next part. */
  blankLines: string[];
}

/** From one model to the next one, with the comments between them. */
interface Gap {
  above:           Part;
  below:           Part;
  /** The model above and the comments: each has its blank lines below it. */
  parts:           Part[];
  blankLinesCount: number;
}

/**
 * Puts one blank line between two whole models that stand side by side in `merged` and in neither source. Where they do so in a source,
 * the blank lines are those of the source; where the two sources differ, they stay as the merge has them. Models of one
 * line that were typed without a blank line above or below them stay a list.
 */
export function withSpacedModels(base: readonly string[], sources: readonly (readonly string[])[], merged: readonly string[]): string[] {
  const baseNamesBySource = sources.map((source) => baseNamesOf(base, source));
  const partsBySource = sources.map((source, index) => partsOf(source, (name) => [baseNamesBySource[index]?.get(name) ?? name]));
  const gapsInSources = partsBySource.flatMap(gapsOf);
  const parts = partsOf(merged, (name) => [...new Set(baseNamesBySource.map((baseNames) => baseNames.get(name) ?? name))]);
  const blankLinesBelow = new Map(parts.map((part) => [part, part.blankLines]));

  const isInCompactList = (model: Part) => model.end - model.start === 1
    && gapsInSources.every(({ above, below, blankLinesCount }) => blankLinesCount === 0 || !(isSame(above, model) || isSame(below, model)));

  for (const gap of gapsOf(parts)) {
    const countsInSources = new Set(gapsInSources.flatMap((sourceGap) => (isSameGap(sourceGap, gap) ? [sourceGap.blankLinesCount] : [])));

    if (countsInSources.size > 1 || (gap.blankLinesCount === 0 && isInCompactList(gap.above) && isInCompactList(gap.below))) continue;

    for (const [index, part] of gap.parts.entries()) blankLinesBelow.set(part, spacedLines(partsBySource, part, gap.parts[index + 1] ?? gap.below));
    const isWithoutBlankLine = gap.parts.every((part) => blankLinesBelow.get(part)?.length === 0);

    if (countsInSources.size === 0 && isWithoutBlankLine) blankLinesBelow.set(gap.above, ['']);
  }

  return [
    ...merged.slice(0, parts[0]?.start),
    ...parts.flatMap((part) => [...merged.slice(part.start, part.end), ...blankLinesBelow.get(part) ?? []]),
  ];
}

/** Between two comments they stay, since a comment of more lines can be changed line by line. */
function spacedLines(partsBySource: Part[][], above: Part, below: Part): string[] {
  if (!above.isModel && !below.isModel) return above.blankLines;
  const counts = new Set(partsBySource.flatMap((parts) => parts.flatMap((part, index) => (isSame(part, above) && isSame(parts[index + 1], below) ? [part.blankLines.length] : []))));
  const [count = 1] = counts;

  return counts.size > 1 || above.blankLines.length === count ? above.blankLines : Array.from({ length: count }, () => '');
}

function gapsOf(parts: Part[]): Gap[] {
  const indexesOfModels = parts.flatMap(({ isModel }, index) => (isModel ? [index] : []));

  return indexesOfModels.flatMap((first, index) => {
    const last = indexesOfModels[index + 1] ?? parts.length;
    const [above, below] = [parts[first], parts[last]];
    const partsInGap = parts.slice(first, last);

    return above && below ? [{ above, below, parts: partsInGap, blankLinesCount: partsInGap.reduce((count, { blankLines }) => count + blankLines.length, 0) }] : [];
  });
}

function isSameGap(first: Gap, second: Gap): boolean {
  return isSame(first.above, second.above) && isSame(first.below, second.below);
}

function isSame(first: Part | undefined, second: Part): boolean {
  return first?.isModel === second.isModel && first.keys.some((key) => second.keys.includes(key));
}

function partsOf(lines: readonly string[], keysOfModel: (name: string) => string[]): Part[] {
  const models = modelBlocks(lines).map(({ name, start, end }) => ({ start, end, keys: keysOfModel(name), isModel: true }));

  const linesBetween = lines.flatMap((line, start) => {
    const isBetween = line.trim() && models.every((model) => start < model.start || start >= model.end);

    return isBetween ? [{ start, end: start + 1, keys: [line], isModel: false }] : [];
  });

  const parts = [...models, ...linesBetween].sort((a, b) => a.start - b.start);

  return parts.map((part, index) => ({ ...part, blankLines: lines.slice(part.end, parts[index + 1]?.start) }));
}

/** The name in the base of each model that the source still has, by its name in the source. */
function baseNamesOf(base: readonly string[], source: readonly string[]): Map<string, string> {
  return new Map(pairedModels(base, source, modelBlocks(base), modelBlocks(source)).map(([baseModel, sourceModel]) => [sourceModel.name, baseModel.name]));
}
