import { describe, expect, test } from 'bun:test';
import { SourceIndex } from './SourceIndex.ts';
import { createSeededRandom } from './testing/SeededRandom.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** Every place of a text, every model and the brackets of every line, found in one look through the source however often they are asked for. */

const TEXTS = ['interface A {', '  id: string', '}', '', 'interface B {', '  id: string', '}'];

/** Models that stay open, and a line that makes the model above it go on. */
const LOOSE_TEXTS = ['interface A {', 'interface B {', 'type C =', '  | {', '  id: string', '  at: {', '}', ''];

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

  test('knows the same as a new index after lines are put in, and without some lines', () => {
    const random = createSeededRandom(32);
    const randomLines = () => SourceLineUtil.toSourceLines(Array.from({ length: random(12) }, () => LOOSE_TEXTS[random(LOOSE_TEXTS.length)] ?? ''));

    for (let round = 0; round < 3000; round++) {
      const index = new SourceIndex(randomLines());

      if (random(4)) knowledgeOf(index);
      index.putIn(random(index.lines.length + 1), randomLines());
      expect(knowledgeOf(index)).toEqual(knowledgeOf(new SourceIndex([...index.lines])));

      const start = random(index.lines.length + 1);
      const end = start + random(index.lines.length - start + 1);
      const rest = index.without({ start, end });

      expect(rest.lines).toEqual([...index.lines.slice(0, start), ...index.lines.slice(end)]);
      expect(knowledgeOf(rest)).toEqual(knowledgeOf(new SourceIndex([...rest.lines])));

      rest.putIn(random(rest.lines.length + 1), randomLines());
      expect(knowledgeOf(rest)).toEqual(knowledgeOf(new SourceIndex([...rest.lines])));
    }
  });
});

function knowledgeOf(index: SourceIndex) {
  return { models: index.models, nestings: index.nestings, places: LOOSE_TEXTS.map((text) => index.placesOf(text)) };
}
