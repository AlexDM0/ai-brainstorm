import { expect, test } from 'bun:test';
import { blankLinesBetweenModels, editedModels, modelsOfSource, modelsWithMovedFields, randomModels, sourceOfModels } from './LookAlikeModels.ts';
import { createSeededRandom } from './SeededRandom.ts';

/** The specs judge a merge by the models read back from its source, so writing and reading must agree. */

test('reads back the models that it wrote, and leaves the models that it edits as they were', () => {
  const random = createSeededRandom(3);
  const models = randomModels(random);
  const source = sourceOfModels(models);
  const edits = Array.from({ length: 20 }, () => editedModels(random, models));

  expect(sourceOfModels(models)).toBe(source);
  expect(edits.map((edited) => modelsOfSource(sourceOfModels(edited)))).toEqual(edits);
  expect(new Set(edits.map(sourceOfModels)).size).toBeGreaterThan(1);
});

test('moves fields without losing one, and leaves the models that it moves them in as they were', () => {
  const random = createSeededRandom(5);
  const models = new Map([['Run', ['  id: string', '  key: string', '  text: string']]]);
  const source = sourceOfModels(models);
  const moved = Array.from({ length: 40 }, () => sourceOfModels(modelsWithMovedFields(random, models)));
  const sortedLines = (text: string) => text.split('\n').sort();

  expect(sourceOfModels(models)).toBe(source);
  expect(moved.some((text) => text !== source && Bun.deepEquals(sortedLines(text), sortedLines(source)))).toBe(true);
});

test('counts the blank lines between models', () => {
  expect(blankLinesBetweenModels('type A = 1\ntype B = 1\n\n\ntype C = 1\n')).toEqual([0, 2]);
});
