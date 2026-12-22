import { describe, expect, test } from 'bun:test';
import { hasOnlyWholeModels, modelAround, modelBlocks, modelNamesIn, withSurroundings } from './ModelBlocks.ts';

/** Where each model starts and ends, also while somebody is still typing it: an open bracket may not take the next model along. */

describe('modelBlocks', () => {
  test('ends a model at its own closing bracket, past the nested ones', () => {
    expect(modelBlocks(['', 'interface A {', '  at: {', '  }', '}', '', 'stray'])).toEqual([{ name: 'A', start: 1, end: 5, isClosed: true }]);
  });

  test('ends a model without a closing bracket at the next one, without the blank lines between', () => {
    expect(modelBlocks(['interface A {', '  id: string', '', 'interface B {', '}'])).toEqual([
      { name: 'A', start: 0, end: 2, isClosed: false },
      { name: 'B', start: 3, end: 5, isClosed: true },
    ]);
  });

  test.each([
    [['type A = string', 'stray'], 1],
    [['type A =', '  | "one"', '  | "two"', '', 'stray'], 3],
    [['type A = {', '} | {', '}', 'stray'], 3],
    [['interface A', '{', '  id: string', '}', 'stray'], 4],
  ])('ends %j at line %i', (lines, end) => {
    expect(modelBlocks(lines)).toEqual([{ name: 'A', start: 0, end, isClosed: true }]);
  });
});

test('names each model once, whatever sources it is in', () => {
  expect(modelNamesIn('type A = string', 'type B = string\ntype A = number')).toEqual(['A', 'B']);
});

describe('hasOnlyWholeModels', () => {
  test.each([
    [['// about A', 'interface A {', '}', '', 'type B = string'], true],
    [['interface A {', '}', '  id: string'], false],
    [['interface A {'], false],
    [['type A = string', 'type A = string'], false],
  ])('of %j is %j', (lines, isWhole) => {
    expect(hasOnlyWholeModels(lines)).toBe(isWhole);
  });
});

describe('withSurroundings', () => {
  const lines = ['type A = string', '', '// about B', 'type B = string', '', 'type C = string'];
  const models = modelBlocks(lines);

  test.each([
    ['the blank line above it, when the range starts with one', 'B', { start: 1, end: 6 }, { start: 1, end: 4 }],
    ['the blank line below it otherwise', 'B', { start: 2, end: 6 }, { start: 2, end: 5 }],
    ['no line outside the range', 'C', { start: 5, end: 6 }, { start: 5, end: 6 }],
  ])('takes %s', (_, name, range, expected) => {
    expect(models.filter((model) => model.name === name).map((model) => withSurroundings(lines, model, range, models))).toEqual([expected]);
  });
});

describe('modelAround', () => {
  const models = modelBlocks(['interface A {', '}', '', 'interface B {', '  id: string']);

  test('knows the model from below its declaration down to its closing bracket', () => {
    expect([0, 1, 2, 3, 4].map((place) => modelAround(models, place)?.name)).toEqual([undefined, 'A', undefined, undefined, 'B']);
  });

  test('counts the end of the source as inside a model that is still open', () => {
    expect(modelAround(models, 5)?.name).toBe('B');
  });

  test('looks at no model above the one that the place is in', () => {
    let reads = 0;

    const countedModels = models.map((model) => ({
      ...model,
      get start() {
        reads++;

        return model.start;
      },
    }));

    expect(modelAround(countedModels, 4)?.name).toBe('B');
    expect(reads).toBe(1);
  });
});
