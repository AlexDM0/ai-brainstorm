import type { Model, ParsedSketch } from '../../lib/model-language/ModelLanguageInterface.ts';
import { type ChangedLine, declaredName, locateAddedLines } from '../../lib/source-lines/SourceLinesInterface.ts';
import type { SketchChange } from '../../shared/board.ts';

/** One field, or one whole model, that a change added or removed. */
export interface Difference {
  kind:       'added' | 'removed';
  modelName:  string | null;
  /** The line itself; null when the whole model came or went. */
  text:       string | null;
  /** The fields of a whole model. */
  fieldCount: number;
}

const CLOSING_BRACE = /^\s*\}/;

/** The model a line stood in, read from the lines above it, nearest last; undefined when they do not reach its start. */
function modelNameAbove(before: string[]): string | null | undefined {
  for (const text of [...before].reverse()) {
    const name = declaredName(text);

    if (name) return name;

    if (CLOSING_BRACE.test(text)) return null;
  }

  return undefined;
}

function modelAround(line: number, models: Model[]): string | null {
  return models.find((model) => line >= model.line && line <= model.endLine)?.name ?? null;
}

function differencesIn(kind: Difference['kind'], lines: ChangedLine[], source: string, models: Model[]): Difference[] {
  const sourceLines = source.split('\n');
  const differences: Difference[] = [];
  let wholeModel: Difference | null = null;

  for (const line of lines) {
    const text = line.text.trim();
    const name = declaredName(text);

    if (name) {
      wholeModel = { kind, modelName: name, text: null, fieldCount: 0 };
      differences.push(wholeModel);
      continue;
    }

    if (text.startsWith('}')) wholeModel = null;

    if (text === '' || text.startsWith('}')) continue;

    if (wholeModel) {
      wholeModel.fieldCount += 1;
      continue;
    }

    const located = kind === 'added' ? locateAddedLines(source, [line])[0] : undefined;
    const neighbour = line.before.at(-1);
    const nearestLine = located ?? (neighbour === undefined ? -1 : sourceLines.indexOf(neighbour));
    const nameAbove = modelNameAbove(line.before);

    differences.push({ kind, modelName: nameAbove === undefined ? modelAround(nearestLine, models) : nameAbove, text, fieldCount: 0 });
  }

  return differences;
}

/** What a change took out and put in, a line per field; a model that came or went as a whole is one line. */
export function changeDifferences(change: SketchChange, source: string, parsed: ParsedSketch): Difference[] {
  return [...differencesIn('removed', change.removed, source, parsed.models), ...differencesIn('added', change.added, source, parsed.models)];
}
