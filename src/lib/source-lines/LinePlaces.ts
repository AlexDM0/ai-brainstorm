import type { ChangedLine, SourceLine } from './@types/SourceLineTypes.ts';
import { contextResemblanceOf, isRightBelowContext } from './ContextResemblance.ts';
import { declaredName } from './DeclaredName.ts';
import { modelAround, modelBlocks } from './ModelBlocks.ts';
import { SourceIndex } from './SourceIndex.ts';
import { NestingUtil } from './utils/NestingUtil.ts';

/**
 * Where an added line is now. `after` is the place of the change before it: on a tie the first place below that wins.
 * A caller that looks for many lines in the same source gives one index for all of them.
 */
export function placeOfAddedLine(lines: SourceLine[], line: ChangedLine, after: number, index: SourceIndex = new SourceIndex(lines)): number | null {
  const candidates = index.placesOf(line.text).filter((candidate) => !lines[candidate]?.changed);
  const place = bestPlace(lines, line, after, candidates, true, index);

  if (place !== null) return place;

  // A model has one name, so its first line is itself wherever it was moved to.
  return declaredName(line.text) !== null && candidates.length === 1 ? (candidates[0] ?? null) : null;
}

/** Where a removed line was: the index it gets when it is put back. */
export function placeOfRemovedLine(lines: SourceLine[], line: ChangedLine, after: number): number | null {
  const candidates = [...lines.keys(), lines.length].filter((place) => !lines[place]?.changed);

  return bestPlace(lines, line, after, candidates, false, new SourceIndex(lines));
}

/** The next line of the same change: right below the previous one, or further down in the same block. */
export function placeBelow(lines: SourceLine[], previous: number, text: string): number | null {
  let passed = NestingUtil.FLAT;

  for (let place = previous + 1; place < lines.length; place++) {
    const line = lines[place];

    if (!line || line.changed) continue;

    if (line.text === text && passed.net === 0) return place;

    if (!text.trim()) return null;
    passed = NestingUtil.stack(passed, NestingUtil.nestingOf(line.text));

    if (passed.lowest < 0) return null;
  }

  return null;
}

/** Leaves only the places in the model that the line belongs to. Without a model of that name, it was renamed or deleted, and each place counts. */
function placesInOwnModel(line: ChangedLine, candidates: number[], { models }: SourceIndex): number[] {
  const ownName = modelAround(modelBlocks(line.before), line.before.length)?.name;

  if (ownName === undefined || declaredName(line.text) !== null || models.every(({ name }) => name !== ownName)) return candidates;

  return candidates.filter((place) => modelAround(models, place)?.name === ownName);
}

function bestPlace(lines: SourceLine[], line: ChangedLine, after: number, candidates: number[], isAdded: boolean, index: SourceIndex): number | null {
  const nextFirst = [...candidates.filter((candidate) => candidate > after), ...candidates.filter((candidate) => candidate <= after)];
  const exactPlace = nextFirst.find((place) => isRightBelowContext(line, lines, place));

  if (exactPlace !== undefined) return exactPlace;
  const mustBeOutsideModels = !isAdded && declaredName(line.text) !== null;
  let best: number | null = null;
  let bestScore = 0;

  for (const place of placesInOwnModel(line, nextFirst, index)) {
    const score = contextResemblanceOf(line, lines, place, isAdded);

    if (score === null || score <= bestScore) continue;

    if (mustBeOutsideModels && lines.slice(0, place).reduce((net, { text }) => net + NestingUtil.nestingOf(text).net, 0) !== 0) continue;
    best = place;
    bestScore = score;
  }

  return best;
}
