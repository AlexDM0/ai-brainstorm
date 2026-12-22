import { describe, expect, test } from 'bun:test';
import { SketchReader } from './SketchReader.ts';
import { tokenizeSource } from './TokenizeSource.ts';

/** The kinds that colour the code; the issues and models are pinned in ParseSketch.spec.ts. */

function kindsIn(source: string): string[] {
  const lines = tokenizeSource(source);

  new SketchReader(lines).read();

  return lines.flat().flatMap(({ text, kind }) => (kind === 'space' || kind === 'punctuation' ? [] : [`${kind} ${text}`]));
}

describe('SketchReader', () => {
  test('tells names, keys, types and references apart', () => {
    expect(kindsIn('interface Run {\n  type: string | Stage\n  [key: string]: Loop.Lesson\n  open: ? | true\n}')).toEqual([
      'keyword interface', 'name Run', 'key type', 'primitive string', 'reference Stage', 'key key', 'primitive string', 'sketch Loop', 'reference Lesson',
      'key open', 'open ?', 'literal true',
    ]);
  });

  test('collects bare references apart from those to another sketch', () => {
    const { references, sketchReferences } = new SketchReader(tokenizeSource('type A = B | C.D')).read();

    expect(references.map(({ text }) => text)).toEqual(['B']);
    expect(sketchReferences.map(({ sketchToken, modelToken }) => [sketchToken.text, modelToken.text])).toEqual([['C', 'D']]);
  });

  test('tells from where to where each field goes, and what it is in', () => {
    const source = 'interface Run { readonly id: string; source: {\n  kind: "a" | "b"\n}[] }\nenum Stage { Design = "design", Build }';
    const sourceLines = source.split('\n');
    const { fields } = new SketchReader(tokenizeSource(source)).read();

    expect(fields.map(({ modelName, parentPath, line, start, endLine, end }) => [modelName, parentPath, sourceLines[line]?.slice(start, line === endLine ? end : undefined), sourceLines[endLine]?.slice(0, end)])).toEqual([
      ['Run', '', 'readonly id: string', 'interface Run { readonly id: string'],
      ['Run', '', 'source: {', '}[]'],
      ['Run', 'source', 'kind: "a" | "b"', '  kind: "a" | "b"'],
      ['Stage', '', 'Design = "design"', 'enum Stage { Design = "design"'],
      ['Stage', '', 'Build', 'enum Stage { Design = "design", Build'],
    ]);
  });
});
