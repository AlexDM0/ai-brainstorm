import type { ChangedLine, RevertedChange, SourceLine } from './@types/SourceLineTypes.ts';
import { declaredName } from './DeclaredName.ts';
import { placeBelow, placeOfAddedLine, placeOfRemovedLine } from './LinePlaces.ts';
import { type LineRange, type ModelBlock, modelAround, modelBlocks, withSurroundings } from './ModelBlocks.ts';
import { pairedModels } from './PairedModels.ts';
import { SourceIndex } from './SourceIndex.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** A model that came or went from its first line to its closing bracket, by its place among the changed lines; `surroundings` holds what sets it apart too. */
interface ChangedModel extends ModelBlock {
  surroundings: LineRange;
}

/** What goes, and what an edit since the change keeps from being taken back. */
interface TakenOutLines {
  /** The place in the source of each added line; null when it is gone or stays. */
  places:         (number | null)[];
  /** The models that hold more or less than the change put in them. */
  modelsThatStay: ModelBlock[];
  /** The names of the added models that stay, or that are gone or renamed. */
  modelsNotFound: Set<string>;
}

/** What to do with a removed line instead of a look for its surroundings: `null` leaves it out, a line is what to put it above, and `END` is below all lines. */
type KnownPlaces = Map<number, SourceLine | typeof END | null>;

const END = Symbol('end of the source');

/** Takes the added lines out and puts the removed ones back, around whatever was edited since. */
export function revertLines(source: string, added: ChangedLine[], removed: ChangedLine[], modelNames?: readonly string[]): string {
  return revertChange(source, { added, removed, modelNames }).source;
}

/** Reverts the lines, and tells which added models stay since they were edited. `modelNames` are the models that were there at the time of the change. */
export function revertChange(source: string, { added, removed, modelNames }: { added: ChangedLine[]; removed: ChangedLine[]; modelNames?: readonly string[] | undefined }): RevertedChange {
  const sourceLines = SourceLineUtil.toSourceLines(source.split('\n'));
  const { places, modelsThatStay, modelsNotFound } = linesToTakeOut(sourceLines, added, modelNames);

  // A model that stays belongs to the change, also what was typed in it: no line goes back into it.
  for (const { start, end } of modelsThatStay) for (const line of sourceLines.slice(start, end)) line.changed = true;
  const placesTakenOut = new Set(places);
  const lines = sourceLines.filter((_, index) => !placesTakenOut.has(index));
  const knownPlaces: KnownPlaces = new Map([...movedModelsToLeaveOut(removed, modelsNotFound), ...placesOfReplacedDeclarations(sourceLines, places, added, removed)]);

  putBackLines(lines, removed, knownPlaces, modelNames);

  return { source: lines.map(({ text }) => text).join('\n'), modelsThatStay: modelsThatStay.map(({ name }) => name) };
}

/** The indexes of the added lines that are still in the source. */
export function locateAddedLines(source: string, added: ChangedLine[], modelNames?: readonly string[]): number[] {
  return placesOfAddedLines(source, added, modelNames).filter((place) => place !== null).sort((a, b) => a - b);
}

/** The place of each added line; null when it is gone. */
function placesOfAddedLines(source: string, added: ChangedLine[], modelNames: readonly string[] | undefined): (number | null)[] {
  const lines = SourceLineUtil.toSourceLines(source.split('\n'));
  const sourceIndex = new SourceIndex(lines);
  let previousInRun: number | null = null;
  let previous = -1;

  return added.map((line, index) => {
    if (!SourceLineUtil.hasSameContext(line, added[index - 1])) previousInRun = null;
    const placeInRun: number | null = previousInRun === null ? null : placeBelow(lines, previousInRun, line.text);
    const place: number | null = placeInRun ?? placeOfAddedLine(lines, line, previous, sourceIndex, modelNames);
    const locatedLine = place === null ? undefined : lines[place];

    if (place === null || !locatedLine) return null;
    locatedLine.changed = true;
    previous = place;
    previousInRun = place;

    return place;
  });
}

/** An added model goes whole, and only when it is still as the change made it. */
function linesToTakeOut(lines: SourceLine[], added: ChangedLine[], modelNames: readonly string[] | undefined): TakenOutLines {
  const texts = lines.map(({ text }) => text);
  const places = placesOfAddedLines(texts.join('\n'), added, modelNames);
  const addedModels = wholeModelsIn(added);
  const models = modelBlocks(texts);
  const modelsThatStay: ModelBlock[] = [];
  const modelsNotFound = new Set<string>();

  for (const { name, start, end, surroundings } of addedModels) {
    const addedLines = added.slice(start, end).map(({ text }) => text);
    const isAsAdded = (model: ModelBlock) => texts.slice(model.start, model.end).join('\n') === addedLines.join('\n');
    const candidates = models.filter((model) => model.name === name).sort((a, b) => Number(b.start === places[start]) - Number(a.start === places[start]));
    const model = candidates.find(isAsAdded);

    if (model) {
      for (let index = start; index < end; index++) places[index] = model.start + index - start;
      continue;
    }

    const modelsWithNewName = modelNames ? models.filter((candidate) => !modelNames.includes(candidate.name)) : [];
    const [renamed] = pairedModels(addedLines, texts, modelBlocks(addedLines), modelsWithNewName);
    const edited = candidates[0] ?? renamed?.[1];
    const linesThatStay = edited ? surroundings : { start, end };

    modelsNotFound.add(name);
    places.fill(null, linesThatStay.start, linesThatStay.end);

    if (edited) modelsThatStay.push(edited);
  }

  const isInModelThatStays = (place: number) => modelsThatStay.some(({ start, end }) => place >= start && place < end);

  return { places: places.map((place) => (place === null || isInModelThatStays(place) ? null : place)), modelsThatStay, modelsNotFound };
}

/** A model that the change moved comes back only when it was taken out of its new place: otherwise it would be there twice, or come back after it was deleted. */
function movedModelsToLeaveOut(removed: ChangedLine[], modelsNotFound: Set<string>): KnownPlaces {
  const moved = wholeModelsIn(removed).filter(({ name }) => modelsNotFound.has(name));

  return new Map(moved.flatMap(({ surroundings: { start, end } }) => Array.from({ length: end - start }, (_, index) => [start + index, null] as const)));
}

/** The first line of a model, such as one with the old name, goes only where the line came out that replaced it. Alone it would open a model around other lines. */
function placesOfReplacedDeclarations(lines: SourceLine[], places: (number | null)[], added: ChangedLine[], removed: ChangedLine[]): KnownPlaces {
  const placesTakenOut = new Set(places);

  return new Map(removed.flatMap(({ text, inModel }, index) => {
    if (!inModel || declaredName(text) === null) return [];
    const replacement = added.findIndex((line) => declaredName(line.text) !== null && line.inModel?.join() === inModel.join());

    if (replacement === -1) return [];
    const place = places[replacement] ?? null;

    return [[index, place === null ? null : (lines.find((_, below) => below > place && !placesTakenOut.has(below)) ?? END)]];
  }));
}

function putBackLines(lines: SourceLine[], removed: ChangedLine[], knownPlaces: KnownPlaces, modelNames: readonly string[] | undefined): void {
  let previous = -1;
  let previousInRun: number | null = null;
  let endOfModelPutBack = 0;
  const removedModels = new Map(wholeModelsIn(removed).map((model) => [model.start, model]));
  // Only a change between sources with whole models names the model of a line.
  const hadWholeModels = removed.some(({ inModel }) => inModel);

  for (const [index, line] of removed.entries()) {
    if (!SourceLineUtil.hasSameContext(line, removed[index - 1])) previousInRun = null;

    const model = removedModels.get(index);
    const knownPlace = knownPlaces.get(index);
    let place: number | null;

    if (knownPlace !== undefined) place = knownPlace === END ? lines.length : knownPlace && placeAbove(lines, knownPlace, previousInRun === null && line.before.at(-1)?.trim() === '');
    else if (previousInRun !== null) place = previousInRun + 1;
    else place = placeOfRemovedLine(lines, line, previous, modelNames) ?? (model ? placeAtEnd(lines) : null);

    if (place === null) {
      previousInRun = null;
      continue;
    }

    if (model && hadWholeModels) place = placeOutsideModels(lines, place);
    const lineAtPlace = lines[place];
    // A new model with the same first line is not the old one.
    const isWhole = !model || removed.slice(index, model.end).every(({ text }, offset) => lines[place + offset]?.text === text);
    // While its model is not back, the same line at this place is one of the next model.
    const isBackAlready = index >= endOfModelPutBack && isWhole && lineAtPlace?.text === line.text && !lineAtPlace.changed;

    if (isBackAlready) lineAtPlace.changed = true;
    else {
      lines.splice(place, 0, { text: line.text, changed: true });
      endOfModelPutBack = model?.end ?? endOfModelPutBack;
    }

    previous = place;
    previousInRun = place;
  }
}

/** The models that came or went from their first line to their closing bracket. */
function wholeModelsIn(changed: ChangedLine[]): ChangedModel[] {
  const runStarts = changed.flatMap((line, index) => (SourceLineUtil.hasSameContext(line, changed[index - 1]) ? [] : [index]));

  return runStarts.flatMap((runStart, run) => {
    const texts = changed.slice(runStart, runStarts[run + 1]).map(({ text }) => text);
    const models = modelBlocks(texts);

    return models.filter(({ isClosed }) => isClosed).map((model) => {
      const { start, end } = withSurroundings(texts, model, { start: 0, end: texts.length }, models);

      return { ...model, start: runStart + model.start, end: runStart + model.end, surroundings: { start: runStart + start, end: runStart + end } };
    });
  });
}

/** Right above `below`, but under it when that is the blank line that the line to put back stood under. */
function placeAbove(lines: SourceLine[], below: SourceLine, stoodUnderBlankLine: boolean): number {
  const place = lines.indexOf(below);

  return stoodUnderBlankLine && !below.text.trim() && lines[place - 1]?.text.trim() ? place + 1 : place;
}

/** Above the model that the place is in, if any. */
function placeOutsideModels(lines: SourceLine[], place: number): number {
  const model = modelAround(modelBlocks(lines.map(({ text }) => text)), place);

  return model?.isClosed ? model.start : place;
}

/** A whole model can stand anywhere; any other line whose surroundings are gone stays out. */
function placeAtEnd(lines: SourceLine[]): number {
  if (lines.at(-1)?.text.trim()) lines.push({ text: '', changed: true });

  return lines.length;
}
