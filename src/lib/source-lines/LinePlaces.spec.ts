import { describe, expect, test } from 'bun:test';
import { placeBelow, placeOfAddedLine, placeOfRemovedLine } from './LinePlaces.ts';
import { SourceIndex } from './SourceIndex.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** Choosing between several places that could be it, and refusing all of them. */

const TWINS = SourceLineUtil.toSourceLines(['a', '}', 'a', '}']);

/** A hundred models with these fields, and how many times the text of a line was read. */
function countedModels(fields: string[]) {
  const reads = { count: 0 };

  const lines = Array.from({ length: 100 }, (_, model) => [`interface Model${model} {`, ...fields, '}', '']).flat().map((text) => ({
    get text() {
      reads.count++;

      return text;
    },
    changed: false,
  }));

  return { lines, reads };
}

describe('placeOfAddedLine', () => {
  test('prefers the first of equal places below the change before it', () => {
    const line = { text: '}', before: ['w', 'x', 'y', 'a'] };
    const lines = SourceLineUtil.toSourceLines(['w', 'x', 'y', 'a', '}', 'w', 'x', 'y', 'a', '}']);

    expect(placeOfAddedLine(lines, line, -1)).toBe(4);
    expect(placeOfAddedLine(lines, line, 4)).toBe(9);
  });

  test('knows the first line of a model anywhere, when it is there once', () => {
    const line = { text: 'interface Lesson {', before: ['p', 'q', 'r', 's'] };

    expect(placeOfAddedLine(SourceLineUtil.toSourceLines(['x', line.text]), line, -1)).toBe(1);
    expect(placeOfAddedLine(SourceLineUtil.toSourceLines([line.text, line.text]), line, -1)).toBeNull();
  });

  test('looks only right above the place when an index of the source is given', () => {
    const { lines, reads } = countedModels(['  id: string', '  key: string']);
    const line = { text: '  key: string', before: ['}', '', 'interface Model60 {', '  id: string'] };
    const index = new SourceIndex(lines);

    index.placesOf(line.text);
    reads.count = 0;
    expect(placeOfAddedLine(lines, line, 297, index)).toBe(302);
    expect(reads.count).toBe(line.before.length);
  });
});

describe('placeOfRemovedLine', () => {
  test('does not go through the source again for each place', () => {
    const { lines, reads } = countedModels(['  id: string']);
    const line = { text: '// key', before: ['a', 'b', 'c', 'd'] };

    expect(placeOfRemovedLine(lines, line, -1)).toBeNull();
    expect(reads.count).toBeLessThan(20 * lines.length);
  });

  test('takes only a quick look at each place when the model of the line is gone and an index of the source is given', () => {
    const { lines, reads } = countedModels(['  id: string', '  key: string']);
    const line = { text: '  user: string', before: ['interface Gone {', '  id: string', '  text: string'] };
    const index = new SourceIndex(lines);

    expect(index.models).toHaveLength(100);
    reads.count = 0;
    expect(placeOfRemovedLine(lines, line, -1, undefined, index)).toBeNull();
    expect(reads.count).toBeLessThanOrEqual(2 * lines.length);
  });

  test('does not check that the source has only whole models when each place left is in a model', () => {
    const { lines, reads } = countedModels(['  id: string', '  key: string']);
    const line = { text: '  user: string', before: ['interface Model60 {', '  id: string', '  text: string'] };
    const index = new SourceIndex(lines);

    expect(index.nestings).toHaveLength(lines.length);
    expect(index.models).toHaveLength(100);
    reads.count = 0;
    expect(placeOfRemovedLine(lines, line, -1, undefined, index)).toBe(303);
    expect(reads.count).toBeLessThan(2.5 * lines.length);
  });

  test('gives the index right below the context', () => {
    expect(placeOfRemovedLine(TWINS, { text: 'x', before: ['a'] }, -1)).toBe(1);
  });

  test('never puts a model inside another one', () => {
    const lines = SourceLineUtil.toSourceLines(['interface A {', '', '  b: string', '}']);

    expect(placeOfRemovedLine(lines, { text: 'interface B {', before: ['x', 'y', '  b: string', ''] }, -1)).toBeNull();
  });
});

describe('a line of a model that is still there', () => {
  const line = { text: '  user: string', before: ['interface Run {', '  id: string', '}', '', 'interface Stage {', '  id: string', '  key: string'] };

  test('goes into that model, not into one that resembles its surroundings more', () => {
    const lines = SourceLineUtil.toSourceLines(['interface Run {', '  id: string', '}', '', 'interface Note {', '  id: string', '  key: string', '}', '', 'interface Stage {', '}']);

    expect(placeOfRemovedLine(lines, line, -1)).toBe(10);
  });
});

describe('a line of a model that is not there any more', () => {
  const line = { text: '  user: string', before: ['interface Stage {', '  id: string', '  key: string'] };
  const lines = SourceLineUtil.toSourceLines(['interface Note {', '  id: string', '  key: string', '  user: string', '}']);

  test('is looked for only in a model with a name that is new since', () => {
    expect(placeOfRemovedLine(lines, line, -1, ['Stage'])).toBe(3);
    expect(placeOfRemovedLine(lines, line, -1, ['Stage', 'Note'])).toBeNull();
    expect(placeOfAddedLine(lines, line, -1, undefined, ['Stage', 'Note'])).toBeNull();
  });

  test('is known by the names that came with it', () => {
    const inNote = { text: '  user: string', before: [], inModel: ['Stage', 'Note'] };

    expect(placeOfAddedLine(lines, { ...inNote, before: ['  id: string', '  key: string'] }, -1)).toBe(3);
    expect(placeOfRemovedLine(lines, { ...inNote, inModel: ['Stage', 'Goal'] }, -1, ['Stage', 'Goal', 'Note'])).toBeNull();
  });
});

describe('placeBelow', () => {
  test('passes lines typed into the same block', () => {
    expect(placeBelow(SourceLineUtil.toSourceLines(['  a: {', '    b: string', '  }', '}']), -1, '}')).toBe(3);
  });

  test('stops where the block ends', () => {
    expect(placeBelow(SourceLineUtil.toSourceLines(['}', '', 'interface B {', '  id: string']), -1, '  id: string')).toBeNull();
  });
});
