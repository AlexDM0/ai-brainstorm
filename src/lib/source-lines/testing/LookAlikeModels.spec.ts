import { expect, test } from 'bun:test';
import { editedModels, modelsOfSource, randomModels, sourceOfModels } from './LookAlikeModels.ts';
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
