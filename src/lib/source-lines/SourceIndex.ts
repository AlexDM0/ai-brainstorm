import type { SourceLine } from './@types/SourceLineTypes.ts';
import { type LineRange, type ModelBlock, modelBlocks } from './ModelBlocks.ts';
import { type Nesting, NestingUtil } from './utils/NestingUtil.ts';

/** Looks through the whole source once, for all the runs of a change. It stays right while lines are marked, and when lines are put in with `putIn`. */
export class SourceIndex {
  readonly lines:         SourceLine[];
  private placesByText:   Map<string, number[]> | null = null;
  private blocks:         ModelBlock[] | null = null;
  private nestingOfLines: Nesting[] | null = null;
  /** Where the lines come from, when this is a source without some of its lines. */
  private whole:          { index: SourceIndex; taken: LineRange } | null = null;

  constructor(lines: SourceLine[]) {
    this.lines = lines;
  }

  putIn(start: number, added: SourceLine[]): void {
    this.lines.splice(start, 0, ...added);
    this.whole = null;
    this.placesByText = null;
    this.blocks &&= modelsAfterSplice(this.blocks, this.lines, { start, end: start }, added.length);
    this.nestingOfLines?.splice(start, 0, ...added.map(({ text }) => NestingUtil.nestingOf(text)));
  }

  /** The index of the source without these lines, until a line is put in this one. */
  without(range: LineRange): SourceIndex {
    const rest = new SourceIndex(outside(this.lines, range));

    rest.whole = { index: this, taken: range };
    rest.blocks = modelsAfterSplice(this.models, rest.lines, range, 0);

    return rest;
  }

  placesOf(text: string): readonly number[] {
    if (this.whole) {
      const { index, taken } = this.whole;

      return index.placesOf(text).filter((place) => place < taken.start || place >= taken.end).map((place) => (place < taken.start ? place : place - (taken.end - taken.start)));
    }

    this.placesByText ??= placesByTextIn(this.lines);

    return this.placesByText.get(text) ?? [];
  }

  get models(): ModelBlock[] {
    this.blocks ??= modelBlocks(this.lines.map(({ text }) => text));

    return this.blocks;
  }

  /** How the brackets on each line add up. */
  get nestings(): readonly Nesting[] {
    this.nestingOfLines ??= this.whole ? outside(this.whole.index.nestings, this.whole.taken) : this.lines.map(({ text }) => NestingUtil.nestingOf(text));

    return this.nestingOfLines;
  }
}

/**
 * The models of `lines`, which has `addedCount` lines where `replaced` was. It reads only from the model above the splice down to the
 * model below it: where a model ends depends on nothing outside those.
 */
function modelsAfterSplice(models: ModelBlock[], lines: readonly SourceLine[], replaced: LineRange, addedCount: number): ModelBlock[] {
  const moved = addedCount - (replaced.end - replaced.start);
  const above = models.filter(({ start }) => start < replaced.start);
  const below = models.flatMap((model) => (model.start >= replaced.end ? [shifted(model, moved)] : []));
  const firstToRead = above.pop()?.start ?? replaced.start;
  const textsToRead = lines.slice(firstToRead, below[0]?.start ?? lines.length).map(({ text }) => text);

  return [...above, ...modelBlocks(textsToRead).map((model) => shifted(model, firstToRead)), ...below];
}

function outside<Item>(items: readonly Item[], { start, end }: LineRange): Item[] {
  return [...items.slice(0, start), ...items.slice(end)];
}

function shifted(model: ModelBlock, by: number): ModelBlock {
  return { ...model, start: model.start + by, end: model.end + by };
}

function placesByTextIn(lines: readonly SourceLine[]): Map<string, number[]> {
  const placesByText = new Map<string, number[]>();

  for (const [place, { text }] of lines.entries()) {
    const places = placesByText.get(text);

    if (places) places.push(place);
    else placesByText.set(text, [place]);
  }

  return placesByText;
}
