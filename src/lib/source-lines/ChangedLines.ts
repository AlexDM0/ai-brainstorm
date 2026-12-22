import type { ChangedLine, LineChanges, SourceLine } from './@types/SourceLineTypes.ts';
import { USUAL_CONTEXT_LINES } from './ContextResemblance.ts';
import { placeOfAddedLine, placeOfRemovedLine } from './LinePlaces.ts';
import { unchangedLines } from './UnchangedLines.ts';
import { hasOnlyWholeModels, type LineRange, modelAround, modelBlocks } from './ModelBlocks.ts';
import { type ModelPair, pairedModels } from './PairedModels.ts';
import { SourceIndex } from './SourceIndex.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** Neighbouring lines that changed together, below the same unchanged line. */
interface ChangedRun {
  unchangedAbove: number;
  start:          number;
  texts:          string[];
}

interface ModelWithNewFirstLine extends LineRange {
  names: string[];
}

/**
 * The lines that differ. `before` holds a few unchanged lines, and more only to reach the start of the model or where those
 * few occur in several places, so that revertLines always finds its way back from `after` to `before`.
 */
export function changedLines(before: string, after: string): LineChanges {
  const beforeLines = before.split('\n');
  const afterLines = after.split('\n');
  const pairs = unchangedLines(beforeLines, afterLines);
  const unchanged = pairs.map(([, afterIndex]) => afterLines[afterIndex] ?? '');
  const sourceToMark = new SourceIndex(SourceLineUtil.toSourceLines(afterLines));
  const sourceToFill = new SourceIndex(SourceLineUtil.toSourceLines(unchanged));
  const modelsWithNewFirstLine = pairsWithNewFirstLine(beforeLines, afterLines);

  return {
    added: describeRuns(
      changedRuns(afterLines, pairs.map(([, afterIndex]) => afterIndex)),
      modelsWithNewFirstLine.map(([before, after]) => ({ ...after, names: [before.name, after.name] })),
      unchanged,
      sourceToMark,
      (source, line, after) => placeOfAddedLine(source.lines, line, after, source),
      ({ start, texts }) => sourceToMark.lines.splice(start, texts.length, ...markedLines(texts)),
    ),
    removed: describeRuns(
      changedRuns(beforeLines, pairs.map(([beforeIndex]) => beforeIndex)),
      modelsWithNewFirstLine.map(([before, after]) => ({ ...before, names: [before.name, after.name] })),
      unchanged,
      sourceToFill,
      (source, line, after) => placeOfRemovedLine(source.lines, line, after, undefined, source),
      ({ start, texts }) => sourceToFill.putIn(start, markedLines(texts)),
    ),
  };
}

/** Halfway a typed bracket a line can seem to be in another model, so there none is named. */
function pairsWithNewFirstLine(before: string[], after: string[]): ModelPair[] {
  const [beforeModels, afterModels] = [modelBlocks(before), modelBlocks(after)];

  if (!hasOnlyWholeModels(before, beforeModels) || !hasOnlyWholeModels(after, afterModels)) return [];

  return pairedModels(before, after, beforeModels, afterModels).filter(([beforeModel, afterModel]) => before[beforeModel.start] !== after[afterModel.start]);
}

function changedRuns(lines: string[], unchangedIndexes: number[]): ChangedRun[] {
  const runs: ChangedRun[] = [];
  let start = 0;

  for (const [unchangedAbove, unchangedIndex] of [...unchangedIndexes, lines.length].entries()) {
    if (unchangedIndex > start) runs.push({ unchangedAbove, start, texts: lines.slice(start, unchangedIndex) });
    start = unchangedIndex + 1;
  }

  return runs;
}

/**
 * Gives every run its context, and doubles it until the run is found where it belongs, as revertLines will look for it. The
 * context reaches into the model above when the run would be found in another model once its own is deleted.
 */
function describeRuns(
  runs: ChangedRun[],
  modelsWithNewFirstLine: ModelWithNewFirstLine[],
  unchanged: string[],
  source: SourceIndex,
  placeOf: (source: SourceIndex, line: ChangedLine, after: number) => number | null,
  apply: (run: ChangedRun) => void,
): ChangedLine[] {
  const described: ChangedLine[] = [];
  const models = modelBlocks(unchanged);
  let endOfPrevious = -1;

  const inModelOf = (index: number): Pick<ChangedLine, 'inModel'> => {
    const names = modelsWithNewFirstLine.find(({ start, end }) => index >= start && index < end)?.names;

    return names ? { inModel: names } : {};
  };

  for (const run of runs) {
    const [text = ''] = run.texts;
    const describeWith = (contextLines: number) => ({ text, before: unchanged.slice(Math.max(0, run.unchangedAbove - contextLines), run.unchangedAbove), ...inModelOf(run.start) });
    const ownModel = modelAround(models, run.unchangedAbove);
    const modelAbove = ownModel && models[models.indexOf(ownModel) - 1];
    let contextLines = Math.max(USUAL_CONTEXT_LINES, ownModel ? run.unchangedAbove - ownModel.start : 0);
    let line = describeWith(contextLines);

    if (modelAbove && placeOf(withoutModelAround(source, run.start), line, -1) !== null) {
      contextLines = Math.max(contextLines, run.unchangedAbove - modelAbove.start);
      line = describeWith(contextLines);
    }

    while (contextLines < run.unchangedAbove && (SourceLineUtil.hasSameContext(line, described.at(-1)) || placeOf(source, line, endOfPrevious) !== run.start)) {
      contextLines *= 2;
      line = describeWith(contextLines);
    }

    apply(run);
    endOfPrevious = run.start + run.texts.length - 1;
    described.push(...run.texts.map((runText, offset) => ({ text: runText, before: [...line.before], ...inModelOf(run.start + offset) })));
  }

  return described;
}

function withoutModelAround(source: SourceIndex, place: number): SourceIndex {
  const model = modelAround(source.models, place);

  return model ? source.without(model) : source;
}

function markedLines(texts: string[]): SourceLine[] {
  return texts.map((text) => ({ text, changed: true }));
}
