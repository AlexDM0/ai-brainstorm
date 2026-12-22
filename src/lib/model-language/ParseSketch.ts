import type { Issue, NamedSource, OpenPoint, ParsedSketch, SketchName, Token } from './@types/ModelLanguageTypes.ts';
import { VOCABULARY } from './constants/Vocabulary.ts';
import { resolveReferences, resolveSketchReferences } from './ResolveReferences.ts';
import { SketchReader } from './SketchReader.ts';
import { tokenizeSource } from './TokenizeSource.ts';

/** Reads any text, half-typed code included; what does not read well becomes an issue. */
export function parseSketch(source: string, elsewhere: SketchName[] = []): ParsedSketch {
  const lines = tokenizeSource(source);
  const { models, fields, issues, references, sketchReferences, openTypes } = new SketchReader(lines).read();

  resolveReferences(references, models, elsewhere, issues);
  resolveSketchReferences(sketchReferences, elsewhere, issues);

  for (const token of lines.flat()) if (token.kind === 'word' && VOCABULARY.keywords.has(token.text)) token.kind = 'keyword';

  return { lines, models, fields, issues: issues.sort(compareIssues), openPoints: openPointsFrom(openTypes, lines), sketchReferences };
}

/** Each sketch, by id, read with the others as `elsewhere`. */
export function parseSketches(sketches: NamedSource[]): Map<string, ParsedSketch> {
  const sketchNames = sketches.map(({ id, name, codeName, source }) => ({ id, name, codeName, modelNames: parseSketch(source).models.map((model) => model.name) }));

  return new Map(sketches.map(({ id, source }) => [id, parseSketch(source, sketchNames.filter((sketch) => sketch.id !== id))]));
}

function openPointsFrom(openTypes: { token: Token; path: string }[], lines: Token[][]): OpenPoint[] {
  const openPoints = new Map<string, OpenPoint>();

  for (const { token: { line }, path } of openTypes) {
    const comment = lines[line]?.find(({ kind }) => kind === 'comment');

    openPoints.set(`${line} ${path}`, { line, path, note: comment?.text.replace(/^\/+/, '').trim() || null });
  }

  return [...openPoints.values()];
}

/** By line, and on one line the errors before the hints. */
function compareIssues(a: Issue, b: Issue): number {
  return a.line - b.line || Number(a.level === 'hint') - Number(b.level === 'hint') || a.start - b.start;
}
