import type { ChangedLine, SourceLine } from './@types/SourceLineTypes.ts';
import { contextResemblanceOf } from './ContextResemblance.ts';
import { declaredName } from './DeclaredName.ts';
import { modelAround, modelBlocks } from './ModelBlocks.ts';
import { NestingUtil } from './utils/NestingUtil.ts';

/** Where an added line is now. `after` is the place of the change before it: on a tie the first place below that wins. */
export function placeOfAddedLine(lines: SourceLine[], line: ChangedLine, after: number): number | null {
  const candidates = placesOfText(lines, line.text);
  const place = bestPlace(lines, line, after, candidates, true);

  if (place !== null) return place;

  // A model has one name, so its first line is itself wherever it was moved to.
  return declaredName(line.text) !== null && candidates.length === 1 ? (candidates[0] ?? null) : null;
}

/** Where a removed line was: the index it gets when it is put back. */
export function placeOfRemovedLine(lines: SourceLine[], line: ChangedLine, after: number): number | null {
  const candidates = [...lines.keys(), lines.length].filter((place) => !lines[place]?.changed);

  return bestPlace(lines, line, after, candidates, false);
}

/** The next line of the same change: right below the previous one, or further down in the same block. */
export function placeBelow(lines: SourceLine[], previous: number, text: string): number | null {
  let passed = NestingUtil.FLAT;

  for (const [index, line] of lines.slice(previous + 1).entries()) {
    if (line.changed) continue;

    if (line.text === text && passed.net === 0) return previous + 1 + index;

    if (!text.trim()) return null;
    passed = NestingUtil.stack(passed, NestingUtil.nestingOf(line.text));

    if (passed.lowest < 0) return null;
  }

  return null;
}

function placesOfText(lines: SourceLine[], text: string): number[] {
  return lines.flatMap((line, place) => (line.text === text && !line.changed ? [place] : []));
}

/** Leaves only the places in the model that the line belongs to. Without a model of that name, it was renamed or deleted, and each place counts. */
function placesInOwnModel(lines: SourceLine[], line: ChangedLine, candidates: number[]): number[] {
  const ownName = modelAround(modelBlocks(line.before), line.before.length)?.name;
  const models = modelBlocks(lines.map(({ text }) => text));

  if (ownName === undefined || declaredName(line.text) !== null || models.every(({ name }) => name !== ownName)) return candidates;

  return candidates.filter((place) => modelAround(models, place)?.name === ownName);
}

function bestPlace(lines: SourceLine[], line: ChangedLine, after: number, candidates: number[], isAdded: boolean): number | null {
  const mustBeOutsideModels = !isAdded && declaredName(line.text) !== null;
  const inOwnModel = new Set(placesInOwnModel(lines, line, candidates));
  let best: number | null = null;
  let bestScore = 0;

  for (const place of [...candidates.filter((candidate) => candidate > after), ...candidates.filter((candidate) => candidate <= after)]) {
    const above = lines.slice(0, place);
    const resemblance = contextResemblanceOf(line, above.flatMap(({ text, changed }) => (changed ? [] : [text])), isAdded);

    if (resemblance?.exact) return place;

    if (!resemblance || resemblance.score <= bestScore || !inOwnModel.has(place)) continue;

    if (mustBeOutsideModels && above.reduce((net, { text }) => net + NestingUtil.nestingOf(text).net, 0) !== 0) continue;
    best = place;
    bestScore = resemblance.score;
  }

  return best;
}
