import type { SourceLine } from './@types/SourceLineTypes.ts';
import { type ModelBlock, modelBlocks } from './ModelBlocks.ts';

/** Looks through the whole source once, for all the runs of a change. It stays right while lines are marked, not when one is put in or taken out. */
export class SourceIndex {
  private readonly lines: readonly SourceLine[];
  private placesByText:   Map<string, number[]> | null = null;
  private blocks:         ModelBlock[] | null = null;

  constructor(lines: readonly SourceLine[]) {
    this.lines = lines;
  }

  placesOf(text: string): readonly number[] {
    this.placesByText ??= placesByTextIn(this.lines);

    return this.placesByText.get(text) ?? [];
  }

  get models(): ModelBlock[] {
    this.blocks ??= modelBlocks(this.lines.map(({ text }) => text));

    return this.blocks;
  }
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
