import { describe, expect, test } from 'bun:test';
import { alignedSections } from './AlignedSections.ts';
import { createSeededRandom } from './testing/SeededRandom.ts';

/** The parts have to cover both sources from top to bottom, or a merge would lose the lines between them. */

const LINES = ['interface A {', 'interface B {', 'type C = string', '  id: string', '  at: {', '}', '', 'stray'];
const RANDOM_ROUNDS = 2000;

function partsOf(before: string[], after: string[]) {
  return alignedSections(before, after).map((section) => ({
    before: before.slice(section.beforeStart, section.beforeEnd), after: after.slice(section.afterStart, section.afterEnd), isModel: section.isModel,
  }));
}

describe('alignedSections', () => {
  test('compares a model with the one of the same name', () => {
    const before = ['interface A {', '}', '', 'interface B {', '}'];
    const after = ['interface B {', '  id: string', '}'];

    expect(partsOf(before, after)).toEqual([
      { before: ['interface A {', '}', ''], after: [], isModel: false },
      { before: ['interface B {', '}'], after, isModel: true },
    ]);
  });

  test('compares a deleted model with nothing, not with the one that came in its place', () => {
    const before = ['interface A {', '  id: string', '}'];
    const after = ['interface B {', '  id: string', '  text: string', '}'];

    expect(partsOf(before, after)).toEqual([{ before: [], after, isModel: false }, { before, after: [], isModel: false }]);
  });

  test('compares a deleted model with nothing, not with a comment in its place', () => {
    const before = ['interface A {', '  // gone', '}'];

    expect(partsOf(before, ['  // gone'])).toEqual([{ before: [], after: ['  // gone'], isModel: false }, { before, after: [], isModel: false }]);
  });

  test('compares a new model with nothing, not with the blank line in its place', () => {
    const model = ['interface A {', '}'];

    expect(partsOf(['// top', ''], ['// top', ...model]).slice(1)).toEqual([{ before: [], after: model, isModel: false }, { before: [''], after: [], isModel: false }]);
  });

  test('covers both sources in order, whatever lines repeat', () => {
    const random = createSeededRandom(20261225);
    const randomLines = () => Array.from({ length: random(16) }, () => LINES[random(LINES.length)] ?? '');

    for (let round = 0; round < RANDOM_ROUNDS; round++) {
      const before = randomLines();
      const after = randomLines();
      const parts = partsOf(before, after);

      expect({ before: parts.flatMap((part) => part.before), after: parts.flatMap((part) => part.after) }).toEqual({ before, after });
    }
  });
});
