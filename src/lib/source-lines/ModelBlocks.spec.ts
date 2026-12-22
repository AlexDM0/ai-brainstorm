import { describe, expect, test } from 'bun:test';
import { modelAround, modelBlocks } from './ModelBlocks.ts';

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

describe('modelAround', () => {
  const models = modelBlocks(['interface A {', '}', '', 'interface B {', '  id: string']);

  test('knows the model from below its declaration down to its closing bracket', () => {
    expect([0, 1, 2, 3, 4].map((place) => modelAround(models, place)?.name)).toEqual([undefined, 'A', undefined, undefined, 'B']);
  });

  test('counts the end of the source as inside a model that is still open', () => {
    expect(modelAround(models, 5)?.name).toBe('B');
  });
});
