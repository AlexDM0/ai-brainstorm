import { describe, expect, test } from 'bun:test';
import { SketchReader } from './SketchReader.ts';
import { tokenizeLine } from './TokenizeLine.ts';

/** The kinds that colour the code; the issues and models are pinned in ParseSketch.spec.ts. */

function kindsIn(source: string): string[] {
  const lines = source.split('\n').map(tokenizeLine);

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
    const { references, sketchReferences } = new SketchReader(['type A = B | C.D'].map(tokenizeLine)).read();

    expect(references.map(({ text }) => text)).toEqual(['B']);
    expect(sketchReferences.map(({ sketchToken, modelToken }) => [sketchToken.text, modelToken.text])).toEqual([['C', 'D']]);
  });
});
