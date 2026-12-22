import type { Model, ParsedSketch, SourceRange } from '../../lib/model-language/ModelLanguageInterface.ts';
import type { SketchChange } from '../../shared/board.ts';
import type { ChangedFragment } from './ChangedFragment.ts';
import { changedSides } from './ChangedSides.ts';
import { fragmentText } from './FragmentText.ts';

/** One field, or one whole model, that a change added or removed. */
export interface Difference {
  kind:       'added' | 'removed';
  modelName:  string | null;
  /** The field as it is written, with the path to it in its model; null when the whole model came or went. */
  text:       string | null;
  /** The fields of a whole model. */
  fieldCount: number;
}

interface PlacedDifference {
  difference: Difference;
  line:       number;
  start:      number;
}

const ONLY_BRACKETS = /^\s*(?:\{|[})\];,\s]*)\s*$/;
const BODY_LEFT_OUT = /\s*=?\s*\{\s*…?\s*\}?$/;
const CUT_OFF_REASONS = new Set(['neverClosed', 'missingType', 'missingBrace']);

/** What a change took out and put in, a line per field; a model that came or went as a whole is one line. */
export function changeDifferences(change: SketchChange, source: string, parsed: ParsedSketch): Difference[] {
  const sourceLines = source.split('\n');

  const modelNameBeside = (neighbour: string) => {
    const line = sourceLines.indexOf(neighbour);

    return parsed.models.find((model) => line >= model.line && line <= model.endLine)?.name ?? null;
  };

  const { removed: removedFragment, added: addedFragment } = changedSides(change, source, parsed);
  const removed = differencesIn('removed', removedFragment, declaredNamesIn(addedFragment), modelNameBeside);
  const added = differencesIn('added', addedFragment, declaredNamesIn(removedFragment), modelNameBeside);

  return [...onlyIn(removed, added), ...onlyIn(added, removed)];
}

/** A line can change around a field that stays as it was: that field neither came nor went. */
function onlyIn(differences: Difference[], others: Difference[]): Difference[] {
  const keyOf = ({ modelName, text }: Difference) => JSON.stringify([modelName, text]);
  const unmatchedOthers = others.map(keyOf);

  return differences.filter((difference) => {
    const match = unmatchedOthers.indexOf(keyOf(difference));

    if (match >= 0) unmatchedOthers.splice(match, 1);

    return match < 0;
  });
}

function declaredNamesIn({ parsed, changedLines }: ChangedFragment): Set<string> {
  return new Set(parsed.models.flatMap(({ name, line }) => (changedLines.has(line) ? [name] : [])));
}

function differencesIn(kind: Difference['kind'], fragment: ChangedFragment, namesOnOtherSide: Set<string>, modelNameBeside: (neighbour: string) => string | null): Difference[] {
  const { parsed: { models, fields }, lines, changedLines } = fragment;
  const differences: PlacedDifference[] = [];
  const toldLines = new Set<number>();

  const tell = ({ line, start }: Pick<SourceRange, 'line' | 'start'>, modelName: string | null, text: string | null, fieldCount = 0) => {
    differences.push({ difference: { kind, modelName, text, fieldCount }, line, start });
  };

  const textOf = (range: SourceRange, toldApart: SourceRange[]) => {
    const { text, lines: textLines } = fragmentText(range, toldApart, fragment);

    for (const line of textLines) toldLines.add(line);

    return text;
  };

  const wholeModels = models.filter((model) => !namesOnOtherSide.has(model.name) && isWhole(model, fragment));

  for (const model of models.filter(({ line }) => changedLines.has(line))) {
    if (wholeModels.includes(model)) {
      tell(model, model.name, null, model.fieldCount);

      for (let line = model.line; line <= model.endLine; line++) toldLines.add(line);
    } else tell(model, null, textOf(model, fields.filter((field) => isInside(field, model))).replace(BODY_LEFT_OUT, ''));
  }

  let lastTold: SourceRange | null = null;

  for (const [index, field] of fields.entries()) {
    const isToldAlready = lastTold?.line === field.line && isInside(field, lastTold);

    if (!changedLines.has(field.line) || isToldAlready || wholeModels.some((model) => isInside(field, model))) continue;
    lastTold = field;
    const text = textOf(field, fieldsInside(field, fields, index).filter(({ line }) => line > field.line));

    tell(field, field.modelName, field.parentPath ? `${field.parentPath}.${text}` : text);
  }

  for (const line of changedLines) {
    const text = lines[line] ?? '';

    if (!toldLines.has(line) && !ONLY_BRACKETS.test(text)) tell({ line, start: 0 }, modelNameAt(line, fragment, modelNameBeside), text.trim());
  }

  return differences.sort((a, b) => a.line - b.line || a.start - b.start).map(({ difference }) => difference);
}

function isInside(range: SourceRange, outer: SourceRange): boolean {
  const startsInside = range.line > outer.line || (range.line === outer.line && range.start >= outer.start);
  const endsInside = range.endLine < outer.endLine || (range.endLine === outer.endLine && range.end <= outer.end);

  return startsInside && endsInside;
}

/** The fields are listed from top to bottom, so those inside a field follow it directly. */
function fieldsInside(outer: SourceRange, fields: SourceRange[], index: number): SourceRange[] {
  const inside: SourceRange[] = [];

  for (let i = index + 1; i < fields.length; i++) {
    const field = fields[i];

    if (!field || !isInside(field, outer)) break;
    inside.push(field);
  }

  return inside;
}

function isWhole(model: Model, fragment: ChangedFragment): boolean {
  for (let line = model.line; line <= model.endLine; line++) if (!fragment.changedLines.has(line)) return false;

  return !isCutOff(model, fragment);
}

/** A fragment ends below the last changed line, which can be halfway a model. */
function isCutOff(model: Model, { parsed }: ChangedFragment): boolean {
  return parsed.issues.some(({ line, reason }) => line >= model.line && line <= model.endLine && CUT_OFF_REASONS.has(reason.kind));
}

/** Changes of an older board can lack the first line of their model; the line above them then shows where they belong. */
function modelNameAt(line: number, fragment: ChangedFragment, modelNameBeside: (neighbour: string) => string | null): string | null {
  const model = fragment.parsed.models.filter((candidate) => candidate.line <= line).at(-1);

  if (model) return line <= model.endLine || isCutOff(model, fragment) ? model.name : null;
  const neighbour = fragment.lines.filter((_, index) => index < line && !fragment.changedLines.has(index)).at(-1);

  return neighbour === undefined ? null : modelNameBeside(neighbour);
}
