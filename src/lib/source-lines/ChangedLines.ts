import type { ChangedLine, LineChanges, SourceLine } from './@types/SourceLineTypes.ts';
import { commonLines } from './CommonLines.ts';
import { USUAL_CONTEXT_LINES } from './ContextResemblance.ts';
import { placeOfAddedLine, placeOfRemovedLine } from './LinePlaces.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** Neighbouring lines that changed together, below the same unchanged line. */
interface ChangedRun {
  unchangedAbove: number;
  start:          number;
  texts:          string[];
}

/**
 * The lines that differ. `before` holds a few unchanged lines, and more only where those few occur in several places,
 * so that revertLines always finds its way back from `after` to `before`.
 */
export function changedLines(before: string, after: string): LineChanges {
  const beforeLines = before.split('\n');
  const afterLines = after.split('\n');
  const pairs = commonLines(beforeLines, afterLines);
  const unchanged = pairs.map(([, afterIndex]) => afterLines[afterIndex] ?? '');
  const linesToMark = SourceLineUtil.toSourceLines(afterLines);
  const linesToFill = SourceLineUtil.toSourceLines(unchanged);

  return {
    added: describeRuns(
      changedRuns(afterLines, pairs.map(([, afterIndex]) => afterIndex)),
      unchanged,
      (line, after) => placeOfAddedLine(linesToMark, line, after),
      ({ start, texts }) => linesToMark.splice(start, texts.length, ...markedLines(texts)),
    ),
    removed: describeRuns(
      changedRuns(beforeLines, pairs.map(([beforeIndex]) => beforeIndex)),
      unchanged,
      (line, after) => placeOfRemovedLine(linesToFill, line, after),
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

/** Gives every run its context, and doubles it until the run is found where it belongs, as revertLines will look for it. */
function describeRuns(
  runs: ChangedRun[],
  unchanged: string[],
  placeOf: (line: ChangedLine, after: number) => number | null,
  apply: (run: ChangedRun) => void,
): ChangedLine[] {
  const described: ChangedLine[] = [];
  let endOfPrevious = -1;

  for (const run of runs) {
    const [text = ''] = run.texts;
    const describeWith = (contextLines: number) => ({ text, before: unchanged.slice(Math.max(0, run.unchangedAbove - contextLines), run.unchangedAbove) });
    let contextLines = USUAL_CONTEXT_LINES;
    let line = describeWith(contextLines);

    while (contextLines < run.unchangedAbove && (SourceLineUtil.hasSameContext(line, described.at(-1)) || placeOf(line, endOfPrevious) !== run.start)) {
      contextLines *= 2;
      line = describeWith(contextLines);
    }

    apply(run);
    endOfPrevious = run.start + run.texts.length - 1;
    described.push(...run.texts.map((runText) => ({ text: runText, before: [...line.before] })));
  }

  return described;
}

function markedLines(texts: string[]): SourceLine[] {
  return texts.map((text) => ({ text, changed: true }));
}
