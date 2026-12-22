import type { SourceLine } from './@types/SourceLineTypes.ts';
import type { Nesting } from './utils/NestingUtil.ts';

export const START_OF_SOURCE = Symbol('start of source');

export type ContextLine = string | typeof START_OF_SOURCE;

/**
 * What is above each place, without the lines of the change itself. It goes through the source once, so that a look from every place
 * does not go up to the start each time. It is right until a line is marked, put in or taken out.
 */
export class LinesAbove {
  private readonly texts:          string[] = [];
  /** How many of `texts` are above each place. */
  private readonly countsAbove:    Int32Array;
  /** How many brackets are open above each line, and below the last one. */
  private readonly levels:         Int32Array;
  /** The fewest brackets that are open anywhere in each line. */
  private readonly lowestLevels:   Int32Array;
  private readonly lowerAbove:     Int32Array;
  private readonly lowestAbove:    Int32Array;
  private readonly indexesByLevel: Map<string, Map<number, number[]>> = new Map();

  constructor(lines: readonly SourceLine[], nestings: readonly Nesting[]) {
    this.countsAbove = new Int32Array(lines.length + 1);
    this.levels = new Int32Array(lines.length + 1);
    this.lowestLevels = new Int32Array(lines.length);
    this.lowerAbove = new Int32Array(lines.length);
    this.lowestAbove = new Int32Array(lines.length);
    let index = 0;
    let level = 0;

    for (const [place, nesting] of nestings.entries()) {
      const line = lines[place];

      this.countsAbove[place] = index;

      if (!line || line.changed) continue;
      const lowestLevel = level + nesting.lowest;

      this.texts.push(line.text);
      this.levels[index] = level;
      this.lowestLevels[index] = lowestLevel;
      this.lowerAbove[index] = nearestLower(this.levels, this.lowerAbove, index - 1, level);
      this.lowestAbove[index] = nearestLower(this.lowestLevels, this.lowestAbove, index - 1, lowestLevel);
      level += nesting.net;
      index++;
      this.levels[index] = level;
    }

    this.countsAbove[lines.length] = index;
  }

  /** Offset 0 is the nearest line; undefined is above the start of the source. */
  lineAbove(place: number, offset: number): ContextLine | undefined {
    const index = this.countAbove(place) - 1 - offset;

    return index === -1 ? START_OF_SOURCE : this.texts[index];
  }

  /** The offset of the nearest such line, unless the brackets on the way to it differ from `expected`. */
  offsetInSameBlock(place: number, contextLine: ContextLine, expected: Nesting): number | null {
    const count = this.countAbove(place);
    const level = this.levels[count] ?? 0;
    const levelBelowLine = level - expected.net;
    const endOfBlock = nearestLower(this.levels, this.lowerAbove, count - 1, level - Math.max(expected.net, 0));
    const endOfReach = Math.max(endOfBlock, nearestLower(this.lowestLevels, this.lowestAbove, count - 1, levelBelowLine + expected.lowest));

    if (contextLine === START_OF_SOURCE) return endOfReach === -1 && levelBelowLine === 0 ? count : null;
    const index = lastBelow(this.indexesOf(contextLine).get(levelBelowLine) ?? [], count);

    return index === undefined || index < endOfReach ? null : count - 1 - index;
  }

  private countAbove(place: number): number {
    return this.countsAbove[place] ?? this.texts.length;
  }

  /** The indexes of a text, by how many brackets are open below it. */
  private indexesOf(text: string): Map<number, number[]> {
    const known = this.indexesByLevel.get(text);

    if (known) return known;
    const indexesByLevel = new Map<number, number[]>();

    for (let index = this.texts.indexOf(text); index !== -1; index = this.texts.indexOf(text, index + 1)) {
      const level = this.levels[index + 1] ?? 0;
      const indexes = indexesByLevel.get(level);

      if (indexes) indexes.push(index);
      else indexesByLevel.set(level, [index]);
    }

    this.indexesByLevel.set(text, indexesByLevel);

    return indexesByLevel;
  }
}

/** The nearest index from `from` up with a value below `limit`, or -1. `lowerAbove` holds that index for the value of each line, so the lines between are skipped. */
function nearestLower(values: Int32Array, lowerAbove: Int32Array, from: number, limit: number): number {
  let index = from;

  while (index >= 0 && (values[index] ?? 0) >= limit) index = lowerAbove[index] ?? -1;

  return index;
}

/** The last of the sorted `indexes` that is below `limit`. */
function lastBelow(indexes: readonly number[], limit: number): number | undefined {
  let low = 0;
  let high = indexes.length;

  while (low < high) {
    const middle = (low + high) >> 1;

    if ((indexes[middle] ?? 0) < limit) low = middle + 1;
    else high = middle;
  }

  return indexes[low - 1];
}
