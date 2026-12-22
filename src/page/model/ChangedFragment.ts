import { type ParsedSketch, parseSketch } from '../../lib/model-language/ModelLanguageInterface.ts';
import { type ChangedLine, SourceLineUtil } from '../../lib/source-lines/SourceLinesInterface.ts';

/** One side of a change, read as code: its lines at their place among the unchanged lines they were recorded with. */
export interface ChangedFragment {
  lines:        string[];
  /** The indexes in `lines` of what the change took out or put in. */
  changedLines: Set<number>;
  parsed:       ParsedSketch;
}

export function changedFragment(changed: ChangedLine[]): ChangedFragment {
  const lines: string[] = [];
  const unchanged: string[] = [];
  const changedLines = new Set<number>();

  for (const [index, line] of changed.entries()) {
    if (!SourceLineUtil.hasSameContext(line, changed[index - 1])) {
      const newContext = line.before.slice(sharedLength(unchanged, line.before));

      lines.push(...newContext);
      unchanged.push(...newContext);
    }

    changedLines.add(lines.length);
    lines.push(line.text);
  }

  return { lines, changedLines, parsed: parseSketch(lines.join('\n')) };
}

/** How much of the context is there already. Two groups of changed lines never have the same place, so one line at least is new. */
function sharedLength(unchanged: string[], context: string[]): number {
  for (let length = Math.min(unchanged.length, context.length - 1); length > 0; length--) {
    const start = unchanged.length - length;

    if (context.slice(0, length).every((text, index) => text === unchanged[start + index])) return length;
  }

  return 0;
}
