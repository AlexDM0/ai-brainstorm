import { describe, expect, test } from 'bun:test';
import { SourceIndex } from './SourceIndex.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** Every place of a text, every model and the brackets of every line, found in one look through the source however often they are asked for. */

const TEXTS = ['interface A {', '  id: string', '}', '', 'interface B {', '  id: string', '}'];

describe('SourceIndex', () => {
  test('gives the places of a text from top to bottom, and none for a text that is not there', () => {
    const index = new SourceIndex(SourceLineUtil.toSourceLines(TEXTS));

    expect(index.placesOf('  id: string')).toEqual([1, 5]);
    expect(index.placesOf('  key: string')).toEqual([]);
  });

  test('reads each line once for its places, once for its models and once for its brackets', () => {
    let reads = 0;

    const lines = TEXTS.map((text) => ({
      get text() {
        reads++;

        return text;
      },
      changed: false,
    }));

    const index = new SourceIndex(lines);

    for (const text of TEXTS) index.placesOf(text);
    expect(reads).toBe(TEXTS.length);

    for (let i = 0; i < TEXTS.length; i++) expect(index.models.map(({ name }) => name)).toEqual(['A', 'B']);
    expect(reads).toBe(2 * TEXTS.length);

    for (let i = 0; i < TEXTS.length; i++) expect(index.nestings.map(({ net }) => net)).toEqual([1, 0, -1, 0, 1, 0, -1]);
    expect(reads).toBe(3 * TEXTS.length);
  });
});
