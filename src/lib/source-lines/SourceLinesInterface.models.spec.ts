import { describe, expect, test } from 'bun:test';
import { changedLines, mergeSources, revertLines } from './SourceLinesInterface.ts';
import { editedModels, type Models, modelsOfSource, randomModels, sourceOfModels } from './testing/LookAlikeModels.ts';
import { createSeededRandom } from './testing/SeededRandom.ts';

/**
 * Each line stays in the model it belongs to, in a merge and in an undo. Models from few names and fields are the hard case.
 * Two edits are left out, since their text is that of a new name: a side that adds and deletes models, and an undo after the
 * first model was deleted. An undo in any other deleted model can look like a new name too, about once in 60,000 rounds.
 */

const RANDOM_ROUNDS = 20_000;
const TIME_LIMIT_MILLISECONDS = 10_000;

/** The fields of `models` that none of `sources` has in the same model. */
function strayFields(models: Models, ...sources: Models[]): string[] {
  return [...models].flatMap(([name, fields]) => fields.filter((field) => !sources.some((source) => source.get(name)?.includes(field))).map((field) => `${name}.${field.trim()}`));
}

describe('models that look alike', () => {
  test('a merge puts no line in another model and loses none that a side added', () => {
    const random = createSeededRandom(20261226);

    for (let round = 0; round < RANDOM_ROUNDS; round++) {
      const base = randomModels(random);
      const mine = editedModels(random, base);
      const theirs = editedModels(random, base);
      const [baseSource, mineSource, theirSource] = [sourceOfModels(base), sourceOfModels(mine), sourceOfModels(theirs)];
      const merged = mergeSources(baseSource, mineSource, theirSource);
      const addedByMine = new Map([...mine].filter(([name]) => base.has(name) || !theirs.has(name)));

      expect({ baseSource, mineSource, theirSource, merged, stray: strayFields(modelsOfSource(merged), mine, theirs) }).toEqual({ baseSource, mineSource, theirSource, merged, stray: [] });
      expect({ baseSource, mineSource, theirSource, merged, lost: strayFields(addedByMine, modelsOfSource(merged), base) }).toEqual({ baseSource, mineSource, theirSource, merged, lost: [] });
    }
  }, TIME_LIMIT_MILLISECONDS);

  test('an undo after later edits puts no line in another model and takes none out of one', () => {
    const random = createSeededRandom(20261227);

    for (let round = 0; round < RANDOM_ROUNDS;) {
      const before = randomModels(random);
      const after = editedModels(random, before);
      const current = editedModels(random, after);
      const [firstName = ''] = after.keys();

      if (!current.has(firstName)) continue;
      round++;
      const [beforeSource, afterSource, currentSource] = [before, after, current].map(sourceOfModels);
      const { added, removed } = changedLines(beforeSource ?? '', afterSource ?? '');
      const undone = revertLines(currentSource ?? '', added, removed);
      const typedSince = new Map([...current].filter(([name]) => before.has(name) && after.has(name)));
      const addedFields = new Map([...after].map(([name, fields]) => [name, fields.filter((field) => !before.get(name)?.includes(field))]));

      expect({ beforeSource, afterSource, currentSource, undone, stray: strayFields(modelsOfSource(undone), before, current) }).toEqual({ beforeSource, afterSource, currentSource, undone, stray: [] });
      expect({ beforeSource, afterSource, currentSource, undone, taken: strayFields(typedSince, modelsOfSource(undone), addedFields) }).toEqual({ beforeSource, afterSource, currentSource, undone, taken: [] });
    }
  }, TIME_LIMIT_MILLISECONDS);
});
