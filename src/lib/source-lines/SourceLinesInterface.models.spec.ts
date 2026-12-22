import { describe, expect, test } from 'bun:test';
import { changedLines, mergeSources, modelNamesIn, revertLines } from './SourceLinesInterface.ts';
import { blankLinesBetweenModels, editedModels, linesOutsideModels, type Models, modelsOfSource, modelsWithMovedFields, randomModels, reorderedModels, sourceOfModels } from './testing/LookAlikeModels.ts';
import { createSeededRandom } from './testing/SeededRandom.ts';

/**
 * Each line stays in the model it belongs to, in a merge and in an undo, and no line is left outside a model. Models from few names
 * and fields are the hard case. A field that a side only moved is there once after a merge, and one blank line stands between the models.
 * A side that adds and deletes models at once is left out, since its text is that of a new name.
 */

const RANDOM_ROUNDS = 20_000;
const TIME_LIMIT_MILLISECONDS = 20_000;

type Random = ReturnType<typeof createSeededRandom>;

type Edit = (random: Random, models: Models) => Models;

const EDITS: [string, Edit][] = [
  ['edited models', editedModels],
  ['edited models that change places', (random, models) => reorderedModels(random, editedModels(random, models))],
  ['models whose fields change places', modelsWithMovedFields],
];

/** The fields that all three sources have in one model, and that `merged` does not have there exactly once. */
function lostOrDoubledFields(base: Models, mine: Models, theirs: Models, merged: Models): string[] {
  return [...merged].flatMap(([name, fields]) => (base.get(name) ?? []).filter((field) => [mine, theirs].every((side) => side.get(name)?.includes(field)) && fields.filter((other) => other === field).length !== 1));
}

function unevenGaps(source: string): number[] {
  return blankLinesBetweenModels(source).filter((count) => count !== 1);
}

/** The fields of `models` that none of `sources` has in the same model. */
function strayFields(models: Models, ...sources: Models[]): string[] {
  return [...models].flatMap(([name, fields]) => fields.filter((field) => !sources.some((source) => source.get(name)?.includes(field))).map((field) => `${name}.${field.trim()}`));
}

/** What `result` should hold of the models that only one side still has, and what it holds: a changed one whole, and an unchanged one not at all. */
function modelsOfOneSide(base: Models, mine: Models, theirs: Models, result: Models, bringsBack: boolean) {
  const names = [...base.keys()].filter((name) => mine.has(name) !== theirs.has(name));

  const expected = names.map((name) => {
    const fields = mine.get(name) ?? (bringsBack ? theirs.get(name) : undefined);

    return [name, fields && !Bun.deepEquals(fields, base.get(name)) ? fields : null];
  });

  return { expected, actual: names.map((name) => [name, result.get(name) ?? null]) };
}

describe.each(EDITS)('%s that look alike', (_, edit) => {
  test('a merge puts no line in another model or outside one, and loses none that a side added', () => {
    const random = createSeededRandom(20261226);

    for (let round = 0; round < RANDOM_ROUNDS; round++) {
      const base = randomModels(random);
      const mine = edit(random, base);
      const theirs = edit(random, base);
      const [baseSource, mineSource, theirSource] = [sourceOfModels(base), sourceOfModels(mine), sourceOfModels(theirs)];
      const merged = mergeSources(baseSource, mineSource, theirSource);
      const mergedModels = modelsOfSource(merged);
      const addedByMine = new Map([...mine].filter(([name]) => base.has(name) || !theirs.has(name)));
      const { expected, actual } = modelsOfOneSide(base, mine, theirs, mergedModels, true);
      const found = { stray: strayFields(mergedModels, mine, theirs), lost: strayFields(addedByMine, mergedModels, base), outside: linesOutsideModels(merged), ofOneSide: actual, moved: lostOrDoubledFields(base, mine, theirs, mergedModels), gaps: unevenGaps(merged) };

      expect({ baseSource, mineSource, theirSource, merged, ...found }).toEqual({ baseSource, mineSource, theirSource, merged, stray: [], lost: [], outside: [], ofOneSide: expected, moved: [], gaps: [] });
    }
  }, TIME_LIMIT_MILLISECONDS);

  test.each(['by its lines', 'by a merge'])('an undo %s after later edits puts no line in another model or outside one, and takes none out of one', (way) => {
    const random = createSeededRandom(20261227);

    for (let round = 0; round < RANDOM_ROUNDS; round++) {
      const before = randomModels(random);
      const after = edit(random, before);
      const current = edit(random, after);
      const [beforeSource, afterSource, currentSource] = [sourceOfModels(before), sourceOfModels(after), sourceOfModels(current)];
      const { added, removed } = changedLines(beforeSource, afterSource);

      const isMerge = way === 'by a merge';

      const undone = isMerge
        ? mergeSources(afterSource, currentSource, beforeSource, { deletedByMine: 'staysDeleted' })
        : revertLines(currentSource, added, removed, modelNamesIn(beforeSource, afterSource));

      const undoneModels = modelsOfSource(undone);
      const typedSince = new Map([...current].filter(([name]) => before.has(name) && after.has(name)));
      const addedFields = new Map([...after].map(([name, fields]) => [name, fields.filter((field) => !before.get(name)?.includes(field))]));
      const { expected, actual } = modelsOfOneSide(after, current, before, undoneModels, false);
      const found = { stray: strayFields(undoneModels, before, current), taken: strayFields(typedSince, undoneModels, addedFields), outside: linesOutsideModels(undone), ofOneSide: actual, moved: isMerge ? lostOrDoubledFields(after, current, before, undoneModels) : [], gaps: isMerge ? unevenGaps(undone) : [] };

      expect({ beforeSource, afterSource, currentSource, undone, ...found }).toEqual({ beforeSource, afterSource, currentSource, undone, stray: [], taken: [], outside: [], ofOneSide: expected, moved: [], gaps: [] });
    }
  }, TIME_LIMIT_MILLISECONDS);
});
