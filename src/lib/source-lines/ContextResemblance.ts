import type { ChangedLine, SourceLine } from './@types/SourceLineTypes.ts';
import { declaredName } from './DeclaredName.ts';
import { modelAround, modelBlocks } from './ModelBlocks.ts';
import { NestingUtil } from './utils/NestingUtil.ts';

/** Fewer lines than this in a context means that the source starts right above them. */
export const USUAL_CONTEXT_LINES = 4;
const REACH_IN_LINES = 3;
const LINE_WEIGHT = 1;
const WEAK_LINE_WEIGHT = 0.25;
const PENALTY_PER_LINE = 0.01;
const MAXIMUM_PENALTY = 0.1;
const SHARE_TO_EXCEED = 0.5;
const REQUIRED_LINES_IN_RENAMED_MODEL = 2;
const START_OF_SOURCE = Symbol('start of source');

type ContextLine = string | typeof START_OF_SOURCE;

type LineAbove = (offset: number) => ContextLine | undefined;

/** All lines of the context are right above the place, with nothing between: no other place can resemble it more. */
export function isRightBelowContext(line: ChangedLine, lines: readonly SourceLine[], place: number): boolean {
  const lineAbove = unchangedLinesAbove(lines, place);

  return contextOf(line).every((contextLine, offset) => contextLine === lineAbove(offset));
}

/**
 * Compares the context of a line with what is above a place, past lines that were inserted, edited or deleted since.
 * Null when it is not the place: the nearest line they share is in another block, or they share too little.
 */
export function contextResemblanceOf(line: ChangedLine, lines: readonly SourceLine[], place: number, isAdded: boolean): number | null {
  const nearestFirst = contextOf(line);
  const lineAbove = unchangedLinesAbove(lines, place);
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
  const isInModel = modelAround(modelBlocks(line.before), line.before.length) !== null;

  for (const [index, contextLine] of nearestFirst.entries()) {
    const weight = weightOf(contextLine);
    const isDeclaration = nameIn(contextLine) !== null;
    const isOwnDeclaration = isInModel && isDeclaration && !ownDeclarationIsPassed;
    const nearby: number | null = anchored ? offsetNearby(lineAbove, offset, contextLine) : offsetInSameBlock(lineAbove, contextLine, missed);
    const found: number | null = nearby ?? (anchored && isOwnDeclaration ? offsetOfDeclaration(lineAbove, offset, contextLine) : null);

    total += weight;
    ownDeclarationIsPassed ||= isDeclaration;

    if (found === null) {
      const beyond = nearestFirst.slice(index + 1);
      const isBelowSameLine = beyond.length === 0 || beyond[0] === lineAbove(offset + 1);
      // changedLines reaches into the model above when another model starts with the same fields: then only the name tells.
      const hasLookAlike = beyond.some((lineBeyond) => nameIn(lineBeyond) !== null);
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

/** The nearest line first. */
function contextOf({ before }: ChangedLine): ContextLine[] {
  const nearestFirst: ContextLine[] = [...before].reverse();

  return before.length < USUAL_CONTEXT_LINES ? [...nearestFirst, START_OF_SOURCE] : nearestFirst;
}

/** Goes up only as far as it is asked, so that the whole source is not copied for each place. */
function unchangedLinesAbove(lines: readonly SourceLine[], place: number): LineAbove {
  const unchanged: string[] = [];
  let next = place - 1;

  return (offset) => {
    for (; unchanged.length <= offset && next >= 0; next--) {
      const line = lines[next];

      if (line && !line.changed) unchanged.push(line.text);
    }

    return offset === unchanged.length ? START_OF_SOURCE : unchanged[offset];
  };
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

/** The nearest such line, unless the brackets on the way to it differ from those on the context lines missed so far. */
function offsetInSameBlock(lineAbove: LineAbove, contextLine: ContextLine, missed: string[]): number | null {
  const expected = missed.reduce((below, text) => NestingUtil.stack(NestingUtil.nestingOf(text), below), NestingUtil.FLAT);
  let passed = NestingUtil.FLAT;
  let offset = 0;

  for (let candidate = lineAbove(offset); candidate !== undefined; candidate = lineAbove(++offset)) {
    if (candidate === contextLine && passed.net === expected.net && passed.lowest >= expected.lowest) return offset;

    if (candidate === START_OF_SOURCE) return null;
    passed = NestingUtil.stack(NestingUtil.nestingOf(candidate), passed);

    if (passed.net > Math.max(expected.net, 0)) return null;
  }

  return null;
}

/** Blank lines and brackets are everywhere, and the start of the source moves with each model added on top. */
function weightOf(contextLine: ContextLine): number {
  return contextLine !== START_OF_SOURCE && /[\p{L}\p{N}]/u.test(contextLine) ? LINE_WEIGHT : WEAK_LINE_WEIGHT;
}
