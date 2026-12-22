import { declaredName } from './DeclaredName.ts';
import { NestingUtil } from './utils/NestingUtil.ts';

/** The lines of one model: from its declaration up to `end`, which is the line below its last one. */
export interface ModelBlock {
  name:     string;
  start:    number;
  end:      number;
  /** Ends by itself, usually with a bracket, not because the source or the next model cut it off. */
  isClosed: boolean;
}

const ENDS_OPEN = /[=|&]\s*$/;
const CONTINUES = /^\s*[|&]/;
const OPENS_BLOCK = /^\s*\{/;

/** The models in a source, top to bottom. A declaration always starts a new model, so one without a closing bracket takes no other model along. */
export function modelBlocks(lines: readonly string[]): ModelBlock[] {
  const names = lines.map(declaredName);

  return names.flatMap((name, start) => {
    if (name === null) return [];
    const nextDeclaration = names.findIndex((other, index) => index > start && other !== null);

    return [{ name, start, ...endOfBlock(lines, start, nextDeclaration === -1 ? lines.length : nextDeclaration) }];
  });
}

/** The model that a line at `place` is in, when the line is put there or stands there; the declaration itself is not in its model. */
export function modelAround(models: ModelBlock[], place: number): ModelBlock | null {
  const model = models.filter(({ start }) => start < place).at(-1);

  return model && (place < model.end || !model.isClosed) ? model : null;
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
