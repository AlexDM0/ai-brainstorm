import { commonLines } from './CommonLines.ts';
import { type ModelBlock, modelBlocks } from './ModelBlocks.ts';
import { pairedModels } from './PairedModels.ts';

/** A part of `before` and the part of `after` to compare it with. One of them is empty when a model was added or deleted. */
export interface AlignedSection {
  beforeStart: number;
  beforeEnd:   number;
  afterStart:  number;
  afterEnd:    number;
  /** The same model on both sides; otherwise lines between the models, or models that only one side has. */
  isModel:     boolean;
}

interface LineRange {
  start: number;
  end:   number;
}

/** A line outside the models, or a whole model that only one side has: `key` is then equal to nothing else. */
interface Unit extends LineRange {
  key:     string | symbol;
  isModel: boolean;
}

const COMMENT = /^\s*(?:\/\/|\/?\*)/;

/**
 * Cuts two sources into parts that belong together, so that no line is ever compared with a line of another model. A bracket or
 * declaration typed halfway moves lines to another model that nobody touched, so there a source that only grew or shrank is one part.
 */
export function alignedSections(before: readonly string[], after: readonly string[]): AlignedSection[] {
  const sections = sectionsByModel(before, after);

  if (hasOnlyWholeModels(before) && hasOnlyWholeModels(after)) return sections;
  const shorterLength = Math.min(before.length, after.length);
  const comparedLines = sections.reduce((count, { beforeStart, beforeEnd, afterStart, afterEnd }) => count + commonLines(before.slice(beforeStart, beforeEnd), after.slice(afterStart, afterEnd)).length, 0);
  const onlyGrewOrShrank = comparedLines < shorterLength && commonLines(before, after).length === shorterLength;

  return onlyGrewOrShrank ? [{ beforeStart: 0, beforeEnd: before.length, afterStart: 0, afterEnd: after.length, isModel: false }] : sections;
}

/** Each model closed and there once, with nothing but blank lines and comments between them. */
function hasOnlyWholeModels(lines: readonly string[]): boolean {
  const models = modelBlocks(lines);
  const linesInModels = new Set(models.flatMap(({ start, end }) => Array.from({ length: end - start }, (_, index) => start + index)));

  return models.every(({ isClosed }) => isClosed)
    && new Set(models.map(({ name }) => name)).size === models.length
    && lines.every((line, index) => linesInModels.has(index) || !line.trim() || COMMENT.test(line));
}

function sectionsByModel(before: readonly string[], after: readonly string[]): AlignedSection[] {
  const beforeModels = modelBlocks(before);
  const afterModels = modelBlocks(after);
  const sections: AlignedSection[] = [];
  let beforeStart = 0;
  let afterStart = 0;

  const alignBetweenModels = (beforeEnd: number, afterEnd: number) => sections.push(...sectionsOfUnits(
    unitsIn(before, beforeModels, { start: beforeStart, end: beforeEnd }),
    unitsIn(after, afterModels, { start: afterStart, end: afterEnd }),
    { beforeStart, beforeEnd, afterStart, afterEnd },
  ));

  for (const [beforeModel, afterModel] of pairedModels(before, after, beforeModels, afterModels)) {
    alignBetweenModels(beforeModel.start, afterModel.start);
    sections.push({ beforeStart: beforeModel.start, beforeEnd: beforeModel.end, afterStart: afterModel.start, afterEnd: afterModel.end, isModel: true });
    beforeStart = beforeModel.end;
    afterStart = afterModel.end;
  }

  alignBetweenModels(before.length, after.length);

  return sections;
}

function unitsIn(lines: readonly string[], models: ModelBlock[], range: LineRange): Unit[] {
  const modelByStart = new Map(models.map((model) => [model.start, model]));
  const units: Unit[] = [];

  for (let start = range.start; start < range.end; start = units.at(-1)?.end ?? range.end) {
    const model = modelByStart.get(start);

    units.push(model ? { key: Symbol(model.name), start, end: model.end, isModel: true } : { key: lines[start] ?? '', start, end: start + 1, isModel: false });
  }

  return units;
}

function sectionsOfUnits(before: Unit[], after: Unit[], range: Omit<AlignedSection, 'isModel'>): AlignedSection[] {
  const sections: AlignedSection[] = [];
  let { beforeStart, afterStart } = range;
  let beforeUnit = 0;
  let afterUnit = 0;

  const addChanged = (beforeEnd: number, afterEnd: number, removed: Unit[], added: Unit[]) => {
    const changed = { beforeStart, beforeEnd, afterStart, afterEnd, isModel: false };
    const areOtherModels = [removed, added].every((units) => units.some(({ isModel }) => isModel));

    if (areOtherModels) sections.push({ ...changed, beforeEnd: beforeStart }, { ...changed, afterStart: afterEnd });
    else if (removed.length + added.length > 0) sections.push(changed);
  };

  for (const [beforeIndex, afterIndex] of commonLines(before.map(({ key }) => key), after.map(({ key }) => key))) {
    const { start: beforeEnd = beforeStart, end: nextBefore = beforeStart } = before[beforeIndex] ?? {};
    const { start: afterEnd = afterStart, end: nextAfter = afterStart } = after[afterIndex] ?? {};

    addChanged(beforeEnd, afterEnd, before.slice(beforeUnit, beforeIndex), after.slice(afterUnit, afterIndex));
    sections.push({ beforeStart: beforeEnd, beforeEnd: nextBefore, afterStart: afterEnd, afterEnd: nextAfter, isModel: false });
    beforeStart = nextBefore;
    afterStart = nextAfter;
    beforeUnit = beforeIndex + 1;
    afterUnit = afterIndex + 1;
  }

  addChanged(range.beforeEnd, range.afterEnd, before.slice(beforeUnit), after.slice(afterUnit));

  return sections;
}
