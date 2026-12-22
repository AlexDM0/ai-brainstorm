import type { ChangedLine, LineChanges, SourceLine } from './@types/SourceLineTypes.ts';
import { USUAL_CONTEXT_LINES } from './ContextResemblance.ts';
import { placeOfAddedLine, placeOfRemovedLine } from './LinePlaces.ts';
import { unchangedLines } from './UnchangedLines.ts';
import { modelAround, modelBlocks } from './ModelBlocks.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** Neighbouring lines that changed together, below the same unchanged line. */
interface ChangedRun {
  unchangedAbove: number;
  start:          number;
  texts:          string[];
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
  const linesToMark = SourceLineUtil.toSourceLines(afterLines);
  const linesToFill = SourceLineUtil.toSourceLines(unchanged);

  return {
    added: describeRuns(
      changedRuns(afterLines, pairs.map(([, afterIndex]) => afterIndex)),
      unchanged,
      linesToMark,
      placeOfAddedLine,
      ({ start, texts }) => linesToMark.splice(start, texts.length, ...markedLines(texts)),
    ),
    removed: describeRuns(
      changedRuns(beforeLines, pairs.map(([beforeIndex]) => beforeIndex)),
      unchanged,
      linesToFill,
      placeOfRemovedLine,
      ({ start, texts }) => linesToFill.splice(start, 0, ...markedLines(texts)),
    ),
  };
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
  unchanged: string[],
  lines: SourceLine[],
  placeOf: (lines: SourceLine[], line: ChangedLine, after: number) => number | null,
  apply: (run: ChangedRun) => void,
): ChangedLine[] {
  const described: ChangedLine[] = [];
  const models = modelBlocks(unchanged);
  let endOfPrevious = -1;

  for (const run of runs) {
    const [text = ''] = run.texts;
    const describeWith = (contextLines: number) => ({ text, before: unchanged.slice(Math.max(0, run.unchangedAbove - contextLines), run.unchangedAbove) });
    const ownModel = modelAround(models, run.unchangedAbove);
    const modelAbove = ownModel && models[models.indexOf(ownModel) - 1];
    let contextLines = Math.max(USUAL_CONTEXT_LINES, ownModel ? run.unchangedAbove - ownModel.start : 0);
    let line = describeWith(contextLines);

    if (modelAbove && placeOf(withoutModelAround(lines, run.start), line, -1) !== null) {
      contextLines = Math.max(contextLines, run.unchangedAbove - modelAbove.start);
      line = describeWith(contextLines);
    }

    while (contextLines < run.unchangedAbove && (SourceLineUtil.hasSameContext(line, described.at(-1)) || placeOf(lines, line, endOfPrevious) !== run.start)) {
      contextLines *= 2;
      line = describeWith(contextLines);
    }

    apply(run);
    endOfPrevious = run.start + run.texts.length - 1;
    described.push(...run.texts.map((runText) => ({ text: runText, before: [...line.before] })));
  }

  return described;
}

function withoutModelAround(lines: SourceLine[], place: number): SourceLine[] {
  const model = modelAround(modelBlocks(lines.map(({ text }) => text)), place);

  return model ? [...lines.slice(0, model.start), ...lines.slice(model.end)] : lines;
}

function markedLines(texts: string[]): SourceLine[] {
  return texts.map((text) => ({ text, changed: true }));
}
