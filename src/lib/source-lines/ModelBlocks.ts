import { declaredName } from './DeclaredName.ts';
import { NestingUtil } from './utils/NestingUtil.ts';

/** `end` is the line below the last one. */
export interface LineRange {
  start: number;
  end:   number;
}

/** The lines of one model, from its declaration on. */
export interface ModelBlock extends LineRange {
  name:     string;
  /** Ends by itself, usually with a bracket, not because the source or the next model cut it off. */
  isClosed: boolean;
}

const ENDS_OPEN = /[=|&]\s*$/;
const CONTINUES = /^\s*[|&]/;
const OPENS_BLOCK = /^\s*\{/;
const COMMENT = /^\s*(?:\/\/|\/?\*)/;

/** The models in a source, top to bottom. A declaration always starts a new model, so one without a closing bracket takes no other model along. */
export function modelBlocks(lines: readonly string[]): ModelBlock[] {
  const declarations = lines.flatMap((line, start) => {
    const name = declaredName(line);

    return name === null ? [] : [{ name, start }];
  });

  return declarations.map(({ name, start }, index) => ({ name, start, ...endOfBlock(lines, start, declarations[index + 1]?.start ?? lines.length) }));
}

/** The names of the models in these sources, each once. */
export function modelNamesIn(...sources: string[]): string[] {
  return [...new Set(sources.flatMap((source) => modelBlocks(source.split('\n')).map(({ name }) => name)))];
}

/** The model that a line at `place` is in, when the line is put there or stands there; the declaration itself is not in its model. */
export function modelAround(models: ModelBlock[], place: number): ModelBlock | null {
  let last = models.length - 1;

  while (last >= 0 && (models[last]?.start ?? 0) >= place) last--;
  const model = models[last];

  return model && (place < model.end || !model.isClosed) ? model : null;
}

/** Each model closed and there once, with nothing but blank lines and comments between them. */
export function hasOnlyWholeModels(lines: readonly string[], models: ModelBlock[] = modelBlocks(lines)): boolean {
  const linesInModels = new Set(models.flatMap(({ start, end }) => Array.from({ length: end - start }, (_, index) => start + index)));

  return models.every(({ isClosed }) => isClosed)
    && new Set(models.map(({ name }) => name)).size === models.length
    && lines.every((line, index) => linesInModels.has(index) || canStandOutsideModels(line));
}

/** Blank lines and comments. */
export function canStandOutsideModels(line: string): boolean {
  return !line.trim() || COMMENT.test(line);
}

/** A model among other lines of `range` that came or went with it: the comment right above it is its own, and so are the blank lines on the side where `range` has them. */
export function withSurroundings(lines: readonly string[], model: ModelBlock, range: LineRange, models: ModelBlock[]): LineRange {
  const isBlank = (index: number) => !lines[index]?.trim();
  let { start, end } = model;

  while (start > range.start && !isBlank(start - 1) && models.every((other) => other.end !== start)) start--;

  if (isBlank(range.start)) while (start > range.start && isBlank(start - 1)) start--;
  else while (end < range.end && isBlank(end)) end++;

  return { start, end };
}

function endOfBlock(lines: readonly string[], start: number, limit: number): Pick<ModelBlock, 'end' | 'isClosed'> {
  let passed = NestingUtil.FLAT;
  let hasBrackets = false;

  for (let i = start; i < limit; i++) {
    const line = lines[i] ?? '';
    const nextLine = i + 1 < limit ? (lines[i + 1] ?? '') : '';
    const nesting = NestingUtil.nestingOf(line);

    passed = NestingUtil.stack(passed, nesting);
    hasBrackets ||= nesting.net !== 0 || nesting.lowest < 0;
    const goesOn = passed.net > 0 || CONTINUES.test(nextLine) || (nextLine.trim() !== '' && ENDS_OPEN.test(line)) || (!hasBrackets && OPENS_BLOCK.test(nextLine));

    if (!goesOn) return { end: i + 1, isClosed: true };
  }

  let end = limit;

  while (end > start + 1 && !lines[end - 1]?.trim()) end--;

  return { end, isClosed: false };
}
