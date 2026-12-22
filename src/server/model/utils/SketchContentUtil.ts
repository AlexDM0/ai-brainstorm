import { renameReferences } from '../../../lib/model-language/ModelLanguageInterface.ts';
import type { Sketch } from '../../../shared/board.ts';
import type { CodeNames } from '../@types/SketchActionTypes.ts';

function codeNamesOf(sketches: Sketch[]): Map<string, string> {
  return new Map(sketches.map((sketch) => [sketch.id, sketch.codeName]));
}

/** Goes through placeholders, so that a name one sketch gave up and another took over is not renamed twice. */
function sourceWithCodeNames(source: string, sketchId: string, from: CodeNames, to: CodeNames): string {
  const renames = [...from].flatMap(([id, oldName]) => {
    const newName = to.get(id);

    return id === sketchId || newName === undefined || newName === oldName ? [] : [{ oldName, newName, placeholder: `$renaming$${id.replaceAll('-', '$')}` }];
  });

  const withPlaceholders = renames.reduce((text, { oldName, placeholder }) => renameReferences(text, oldName, placeholder), source);

  return renames.reduce((text, { placeholder, newName }) => renameReferences(text, placeholder, newName), withPlaceholders);
}

function refersTo(source: string, codeName: string): boolean {
  return renameReferences(source, codeName, `$${codeName}`) !== source;
}

/** Changes every line of the source and of the recorded changes in the same way, so a change can still be found and undone. */
function withLines(sketch: Sketch, changedLine: (line: string) => string): Sketch {
  const changedLinesOf = (lines: Sketch['changes'][number]['added']) => lines.map((line) => ({ text: changedLine(line.text), before: line.before.map(changedLine) }));

  return {
    ...sketch,
    source:  sketch.source.split('\n').map(changedLine).join('\n'),
    changes: sketch.changes.map((change) => ({ ...change, added: changedLinesOf(change.added), removed: changedLinesOf(change.removed) })),
  };
}

function withCodeNames(sketch: Sketch, from: CodeNames, to: CodeNames): Sketch {
  return withLines(sketch, (line) => sourceWithCodeNames(line, sketch.id, from, to));
}

function linesOf(sketch: Sketch): string[] {
  const recordedLines = sketch.changes.flatMap((change) => [...change.added, ...change.removed]).flatMap((line) => [line.text, ...line.before]);

  return [...sketch.source.split('\n'), ...recordedLines];
}

/** The revision and the accepted edit ids tell how a sketch came to its content, and are not part of it. */
function isSameContent(first: Sketch, second: Sketch): boolean {
  return Bun.deepEquals({ ...first, revision: 0, acceptedEditIds: [] }, { ...second, revision: 0, acceptedEditIds: [] });
}

/** Compares what sketches hold, and carries code names into the references in them. */
export const SketchContentUtil = { codeNamesOf, sourceWithCodeNames, refersTo, withLines, withCodeNames, linesOf, isSameContent } as const;
