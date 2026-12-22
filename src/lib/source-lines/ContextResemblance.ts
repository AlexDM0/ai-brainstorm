import type { ChangedLine, SourceLine } from './@types/SourceLineTypes.ts';
import { declaredName } from './DeclaredName.ts';
import { type ContextLine, type LinesAbove, START_OF_SOURCE } from './LinesAbove.ts';
import { type ModelBlock, modelAround, modelBlocks } from './ModelBlocks.ts';
import { type Nesting, NestingUtil } from './utils/NestingUtil.ts';

/** Fewer lines than this in a context means that the source starts right above them. */
export const USUAL_CONTEXT_LINES = 4;
const REACH_IN_LINES = 3;
const LINE_WEIGHT = 1;
const WEAK_LINE_WEIGHT = 0.25;
const PENALTY_PER_LINE = 0.01;
const MAXIMUM_PENALTY = 0.1;
const SHARE_TO_EXCEED = 0.5;
const REQUIRED_LINES_IN_RENAMED_MODEL = 2;

/** What a line needs to be compared with many places. */
export interface LineContext {
  line:         ChangedLine;
  nearestFirst: ContextStep[];
  isInModel:    boolean;
}

interface ContextStep {
  contextLine:     ContextLine;
  weight:          number;
  isDeclaration:   boolean;
  /** How the brackets on the context lines below this one add up. */
  expectedNesting: Nesting;
}

type LineAbove = (offset: number) => ContextLine | undefined;

export function contextOf(line: ChangedLine): LineContext {
  const nearestFirst: ContextLine[] = [...line.before].reverse();
  let expectedNesting = NestingUtil.FLAT;

  if (line.before.length < USUAL_CONTEXT_LINES) nearestFirst.push(START_OF_SOURCE);

  return {
    line,
    nearestFirst: nearestFirst.map((contextLine) => {
      const step: ContextStep = { contextLine, weight: weightOf(contextLine), isDeclaration: nameIn(contextLine) !== null, expectedNesting };

      if (contextLine !== START_OF_SOURCE) expectedNesting = NestingUtil.stack(NestingUtil.nestingOf(contextLine), expectedNesting);

      return step;
    }),
    isInModel: modelAround(modelBlocks(line.before), line.before.length) !== null,
  };
}

/** All lines of the context are right above the place, with nothing between: no other place can resemble it more. */
export function isRightBelowContext({ before }: ChangedLine, lines: readonly SourceLine[], place: number): boolean {
  const above = placeAbove(before, lines, place);

  return above !== null && (before.length >= USUAL_CONTEXT_LINES || above < 0);
}

/**
 * The places that contextResemblanceOf can take. When the model of the context is gone from the source, only a model with another name and
 * the same lines right above the place can be it, and that is a quick look.
 */
export function placesThatCanResemble({ line, nearestFirst, isInModel }: LineContext, lines: readonly SourceLine[], places: number[], models: readonly ModelBlock[]): number[] {
  const linesInModel = nearestFirst.findIndex(({ isDeclaration }) => isDeclaration);
  const modelName = nameIn(nearestFirst[linesInModel]?.contextLine);

  if (!isInModel || models.some(({ name }) => name === modelName)) return places;

  if (nearestFirst.slice(0, linesInModel).filter(({ weight }) => weight === LINE_WEIGHT).length < REQUIRED_LINES_IN_RENAMED_MODEL) return [];
  const ownLines = line.before.slice(-linesInModel);

  return places.filter((place) => placeAbove(ownLines, lines, place) !== null);
}

/**
 * Compares the context of a line with what is above a place, past lines that were inserted, edited or deleted since.
 * Null when it is not the place: the nearest line they share is in another block, or they share too little.
 */
export function contextResemblanceOf({ line, nearestFirst, isInModel }: LineContext, linesAbove: LinesAbove, place: number, isAdded: boolean): number | null {
  const lineAbove: LineAbove = (above) => linesAbove.lineAbove(place, above);
  let missed: string[] = [];
  let offset = 0;
  let score = 0;
  let total = 0;
  let sharedLines = 0;
  let anchored = false;
  let exact = true;
  let missesDeclaration = false;
  let ownDeclarationIsPassed = false;
  let ownModelIsFound = false;

  for (const [index, { contextLine, weight, isDeclaration, expectedNesting }] of nearestFirst.entries()) {
    const isOwnDeclaration = isInModel && isDeclaration && !ownDeclarationIsPassed;
    const nearby: number | null = anchored ? offsetNearby(lineAbove, offset, contextLine) : linesAbove.offsetInSameBlock(place, contextLine, expectedNesting);
    const found: number | null = nearby ?? (anchored && isOwnDeclaration ? offsetOfDeclaration(lineAbove, offset, contextLine) : null);

    total += weight;
    ownDeclarationIsPassed ||= isDeclaration;

    if (found === null) {
      const beyond = nearestFirst.slice(index + 1);
      const isBelowSameLine = beyond.length === 0 || beyond[0]?.contextLine === lineAbove(offset + 1);
      // changedLines reaches into the model above when another model starts with the same fields: then only the name tells.
      const hasLookAlike = beyond.some((stepBeyond) => stepBeyond.isDeclaration);
      const isRenamed = exact && sharedLines >= REQUIRED_LINES_IN_RENAMED_MODEL && nameIn(lineAbove(offset)) !== null && isBelowSameLine && !hasLookAlike;

      if (isOwnDeclaration && !isRenamed) return null;
      exact = false;

      if (contextLine === START_OF_SOURCE) continue;
      missed.push(contextLine);
      missesDeclaration ||= isDeclaration;
      continue;
    }

    const isContextItself = missed.includes(line.text) || (!line.text.trim() && found > 0);

    if (!anchored && isAdded && isContextItself) return null;
    exact &&= found === offset;
    score += weight - Math.min(Math.abs(found - offset - missed.length) * PENALTY_PER_LINE, MAXIMUM_PENALTY);

    if (weight === LINE_WEIGHT) sharedLines += 1;
    ownModelIsFound ||= isOwnDeclaration;
    offset = found + 1;
    missed = [];
    anchored = true;
  }

  // Taking a line out of the wrong model costs more than leaving it, so a model with another name needs more proof.
  if (isAdded && !isInModel && missesDeclaration && sharedLines < REQUIRED_LINES_IN_RENAMED_MODEL) return null;

  return anchored && (ownModelIsFound || score > total * SHARE_TO_EXCEED) ? score : null;
}

/** The first place above all `texts` and the changed lines there, when they are right above `place` with nothing else between; -1 is the start of the source. */
function placeAbove(texts: readonly string[], lines: readonly SourceLine[], place: number): number | null {
  let above = place - 1;

  for (let i = texts.length - 1; i >= 0; i--) {
    while (lines[above]?.changed) above--;

    if (lines[above]?.text !== texts[i]) return null;
    above--;
  }

  while (lines[above]?.changed) above--;

  return above;
}

function nameIn(line: ContextLine | undefined): string | null {
  return line === undefined || line === START_OF_SOURCE ? null : declaredName(line);
}

/** The start of the model that the spot is in, however much was typed above the spot, when it still has the name. */
function offsetOfDeclaration(lineAbove: LineAbove, from: number, declaration: ContextLine): number | null {
  for (let offset = from; lineAbove(offset) !== undefined; offset++) {
    const name = nameIn(lineAbove(offset));

    if (name !== null) return name === nameIn(declaration) ? offset : null;
  }

  return null;
}

function offsetNearby(lineAbove: LineAbove, from: number, contextLine: ContextLine): number | null {
  for (let offset = from; offset <= from + REACH_IN_LINES; offset++) if (lineAbove(offset) === contextLine) return offset;

  return null;
}

/** Blank lines and brackets are everywhere, and the start of the source moves with each model added on top. */
function weightOf(contextLine: ContextLine): number {
  return contextLine !== START_OF_SOURCE && /[\p{L}\p{N}]/u.test(contextLine) ? LINE_WEIGHT : WEAK_LINE_WEIGHT;
}
