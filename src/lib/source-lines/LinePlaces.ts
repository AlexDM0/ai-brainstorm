import type { ChangedLine, SourceLine } from './@types/SourceLineTypes.ts';
import { contextOf, contextResemblanceOf, isRightBelowContext, placesThatCanResemble } from './ContextResemblance.ts';
import { declaredName } from './DeclaredName.ts';
import { LinesAbove } from './LinesAbove.ts';
import { canStandOutsideModels, hasOnlyWholeModels, modelAround, modelBlocks } from './ModelBlocks.ts';
import { SourceIndex } from './SourceIndex.ts';
import { NestingUtil } from './utils/NestingUtil.ts';

/**
 * Where an added line is now. `after` is the place of the change before it: on a tie the first place below that wins.
 * A caller that looks for many lines in the same source gives one index for all of them. `modelNames` are the models that were there at the
 * time of the change: one of those is never taken for the model of the line with a new name.
 */
export function placeOfAddedLine(lines: SourceLine[], line: ChangedLine, after: number, index: SourceIndex = new SourceIndex(lines), modelNames?: readonly string[]): number | null {
  const candidates = index.placesOf(line.text).filter((candidate) => !lines[candidate]?.changed);
  const place = bestPlace(lines, line, after, candidates, true, index, modelNames);

  if (place !== null) return place;

  // A model has one name, so its first line is itself wherever it was moved to.
  return declaredName(line.text) !== null && candidates.length === 1 ? (candidates[0] ?? null) : null;
}

/** Where a removed line was: the index it gets when it is put back. */
export function placeOfRemovedLine(lines: SourceLine[], line: ChangedLine, after: number, modelNames?: readonly string[], index: SourceIndex = new SourceIndex(lines)): number | null {
  const candidates: number[] = [];

  for (let place = 0; place <= lines.length; place++) if (!lines[place]?.changed) candidates.push(place);

  return bestPlace(lines, line, after, candidates, false, index, modelNames);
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

/** Leaves only the places in the model that the line belongs to. Without a model of that name it was deleted or renamed, and then only a model with a new name can be it. */
function placesInOwnModel(line: ChangedLine, candidates: number[], { models }: SourceIndex, modelNames: readonly string[] | undefined): number[] {
  const nameAbove = modelAround(modelBlocks(line.before), line.before.length)?.name;
  const ownNames = line.inModel ?? (nameAbove === undefined ? [] : [nameAbove]);

  if (ownNames.length === 0 || declaredName(line.text) !== null) return candidates;

  if (models.some(({ name }) => ownNames.includes(name))) return candidates.filter((place) => ownNames.includes(modelAround(models, place)?.name ?? ''));

  if (!modelNames) return candidates;

  return candidates.filter((place) => {
    const model = modelAround(models, place);

    return model !== null && !modelNames.includes(model.name);
  });
}

/** Not inside a whole model, unless there is no other place. */
function firstOutsideModels(places: number[], { models }: SourceIndex): number | undefined {
  return places.find((place) => !modelAround(models, place)?.isClosed) ?? places[0];
}

function bestPlace(lines: SourceLine[], line: ChangedLine, after: number, candidates: number[], isAdded: boolean, index: SourceIndex, modelNames?: readonly string[]): number | null {
  const next = candidates.findIndex((candidate) => candidate > after);
  const nextFirst = next > 0 ? [...candidates.slice(next), ...candidates.slice(0, next)] : candidates;
  const mustBeOutsideModels = !isAdded && declaredName(line.text) !== null;
  // The context of a line with `inModel` is above its model, so it can be the same above another one.
  const placesToCompare = line.inModel ? placesInOwnModel(line, nextFirst, index, modelNames) : nextFirst;
  const isExact = (place: number) => isRightBelowContext(line, lines, place);
  const exactPlace = mustBeOutsideModels ? firstOutsideModels(placesToCompare.filter(isExact), index) : placesToCompare.find(isExact);

  if (exactPlace !== undefined) return exactPlace;
  const ownPlaces = placesInOwnModel(line, nextFirst, index, modelNames);

  if (ownPlaces.length === 0) return null;
  const context = contextOf(line);
  const placesInModel = placesThatCanResemble(context, lines, ownPlaces, index.models);

  if (placesInModel.length === 0) return null;
  const isInAnyModel = (place: number) => modelAround(index.models, place) !== null;
  const canBeInModel = !isAdded && !mustBeOutsideModels && !canStandOutsideModels(line.text);
  const mustBeInModel = canBeInModel && !placesInModel.every(isInAnyModel) && hasOnlyWholeModels(lines.map(({ text }) => text), index.models);
  const places = mustBeInModel ? placesInModel.filter(isInAnyModel) : placesInModel;
  const linesAbove = new LinesAbove(lines, index.nestings);
  let best: number | null = null;
  let bestScore = 0;

  for (const place of places) {
    const score = contextResemblanceOf(context, linesAbove, place, isAdded);

    if (score === null || score <= bestScore) continue;

    if (mustBeOutsideModels && lines.slice(0, place).reduce((net, { text }) => net + NestingUtil.nestingOf(text).net, 0) !== 0) continue;
    best = place;
    bestScore = score;
  }

  return best;
}
