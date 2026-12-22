import { describe, expect, test } from 'bun:test';
import { changedLines } from './ChangedLines.ts';
import { locateAddedLines, revertChange, revertLines } from './RevertLines.ts';

/**
 * Taking a change back after later edits: only the added lines go, a look-alike in another model never does, and a line
 * that is gone is skipped. Without later edits ChangedLines.spec.ts holds the promise.
 */

const RUN = 'interface Run {\n  id: string\n  project: string\n  minutes: number\n}';
const STAGE = 'interface Stage {\n  id: string\n  model: string\n}';
const STAGE_WITH_MINUTES = 'interface Stage {\n  id: string\n  model: string\n  minutes: number\n}';
const LESSON = 'interface Lesson {\n  id: string\n  text: string\n}';
const RUN_WITHOUT_MINUTES = RUN.replace('  minutes: number\n', '');

function sourceOf(...models: string[]): string {
  return models.join('\n\n');
}

function revertAfterEdit(before: string, after: string, edited: string): string {
  const { added, removed } = changedLines(before, after);

  return revertLines(edited, added, removed);
}

describe('revertLines', () => {
  const before = sourceOf(RUN, STAGE);
  const after = sourceOf(RUN_WITHOUT_MINUTES, STAGE_WITH_MINUTES);

  test('takes a field back to the model it came from', () => {
    expect(revertAfterEdit(before, after, after)).toBe(before);
  });

  test('keeps a model that was added on top since', () => {
    expect(revertAfterEdit(before, after, sourceOf(LESSON, after))).toBe(sourceOf(LESSON, before));
  });

  test('puts the first field of the first model back below a model that was added on top since', () => {
    expect(revertAfterEdit(RUN, RUN.replace('  id: string\n', ''), sourceOf(LESSON, RUN.replace('  id: string\n', '')))).toBe(sourceOf(LESSON, RUN));
  });

  test('keeps a model that was added at the end since', () => {
    expect(revertAfterEdit(before, after, sourceOf(after, LESSON))).toBe(sourceOf(before, LESSON));
  });

  test('works on models that changed places since', () => {
    expect(revertAfterEdit(before, after, sourceOf(STAGE_WITH_MINUTES, RUN_WITHOUT_MINUTES))).toBe(sourceOf(STAGE, RUN));
  });

  test('works on models that were renamed since', () => {
    const rename = (source: string) => source.replace('interface Run', 'interface Attempt').replace('interface Stage', 'interface Step');

    expect(revertAfterEdit(before, after, rename(after))).toBe(rename(before));
  });

  test('keeps fields that were typed around the change since', () => {
    const edited = after.replace('  project: string', '  project: Project\n  owner: Person');

    expect(revertAfterEdit(before, after, edited)).toBe(sourceOf('interface Run {\n  id: string\n  project: Project\n  minutes: number\n  owner: Person\n}', STAGE));
  });

  test('leaves an added line that was edited since', () => {
    const edited = after.replace('minutes: number', 'minutes: number | null');

    expect(revertAfterEdit(before, after, edited)).toBe(sourceOf(RUN, STAGE_WITH_MINUTES.replace('minutes: number', 'minutes: number | null')));
  });

  test('does not put a line back twice when it is back already', () => {
    expect(revertAfterEdit(before, after, sourceOf(RUN, STAGE_WITH_MINUTES))).toBe(before);
  });

  test('drops a removed field whose model was deleted since', () => {
    expect(revertAfterEdit(before, after, sourceOf(STAGE_WITH_MINUTES, LESSON))).toBe(sourceOf(STAGE, LESSON));
  });

  test('puts no field of a deleted model in one with the same first fields', () => {
    const note = 'interface Note {\n  id: string\n  model: string\n  text: string\n}';

    expect(revertAfterEdit(sourceOf(note, STAGE_WITH_MINUTES), sourceOf(note, STAGE), note)).toBe(note);
    expect(revertAfterEdit(sourceOf(RUN, STAGE_WITH_MINUTES, note), sourceOf(RUN, STAGE, note), sourceOf(RUN, note))).toBe(sourceOf(RUN, note));
  });

  test('puts a field back in its own model when little else in it is as it was', () => {
    const edited = 'interface Stage {\n  key: string\n  name: string\n}';

    expect(revertAfterEdit(sourceOf(RUN, STAGE_WITH_MINUTES), sourceOf(RUN, STAGE), sourceOf(RUN, edited))).toBe(sourceOf(RUN, edited.replace('\n}', '\n  minutes: number\n}')));
  });

  test('puts a removed model back whole above a look-alike whose first line changed too', () => {
    const [before, after] = [sourceOf(STAGE, STAGE.replace('Stage', 'Step')), `export ${STAGE.replace('Stage', 'Step')}`];

    expect(revertAfterEdit(before, after, after.replace('\n}', '\n  user: string\n}'))).toBe(before.replace(/\}$/, '  user: string\n}'));
  });

  test('leaves the same field in another model alone when the added one is deleted', () => {
    const { added, removed } = changedLines(sourceOf(LESSON, STAGE), sourceOf(LESSON, STAGE_WITH_MINUTES));
    const edited = sourceOf(LESSON.replace('  text: string', '  text: string\n  minutes: number'), STAGE);

    expect(revertLines(edited, added, removed)).toBe(edited);
  });

  test('leaves the same field in another model alone when the whole model is deleted', () => {
    const text = '  text: string\n';
    const { added, removed } = changedLines(sourceOf('interface Note {\n  id: string\n}', LESSON), sourceOf(`interface Note {\n  id: string\n${text}}`, LESSON));

    expect(revertLines(LESSON, added, removed)).toBe(LESSON);
  });

  test('takes out an added model among look-alikes', () => {
    expect(revertAfterEdit(sourceOf(RUN, STAGE), sourceOf(RUN, LESSON, STAGE), sourceOf(RUN, LESSON, STAGE_WITH_MINUTES))).toBe(sourceOf(RUN, STAGE_WITH_MINUTES));
  });

  test.each([
    ['typed in', LESSON.replace('  text: string', '  text: string\n  source: Run')],
    ['shortened', LESSON.replace('  text: string\n', '')],
    ['renamed', LESSON.replace('Lesson', 'Course')],
  ])('leaves an added model whole that was %s since, and names it', (_, lesson) => {
    const edited = sourceOf(RUN, lesson, STAGE_WITH_MINUTES);
    const { added, removed } = changedLines(sourceOf(RUN, STAGE), sourceOf(RUN, LESSON, STAGE_WITH_MINUTES));

    expect(revertChange(edited, { added, removed, modelNames: ['Run', 'Lesson', 'Stage'] })).toEqual({ source: sourceOf(RUN, lesson, STAGE), modelsThatStay: [lesson.includes('Course') ? 'Course' : 'Lesson'] });
  });

  test('takes out the added model that is as it was beside one that stays', () => {
    const lesson = LESSON.replace('  text: string', '  text: string\n  source: Run');

    expect(revertAfterEdit(RUN, sourceOf(RUN, LESSON, STAGE), sourceOf(RUN, lesson, STAGE))).toBe(sourceOf(RUN, lesson));
  });

  test('puts no second copy of a moved model back when it was edited at its new place or deleted', () => {
    const [before, after] = [sourceOf(LESSON, RUN, STAGE), sourceOf(RUN, STAGE, LESSON)];
    const edited = after.replace('text: string', 'text: string\n  source: Run');

    expect(revertAfterEdit(before, after, edited)).toBe(edited);
    expect(revertAfterEdit(before, after, sourceOf(RUN, STAGE))).toBe(sourceOf(RUN, STAGE));
  });

  test('puts a removed model back whole beside a new one with its name', () => {
    const lesson = 'interface Lesson {\n  author: Person\n}';
    const reverted = revertAfterEdit(sourceOf(RUN, LESSON), RUN, sourceOf(RUN, lesson));

    expect(reverted).toContain(lesson);
    expect(reverted).toContain(LESSON);
  });

  describe('a field whose model is gone', () => {
    const note = 'interface Note {\n  id: string\n  model: string\n  text: string\n}';
    const [before, after] = [sourceOf(note, STAGE), sourceOf(note.replace('  text: string\n', ''), STAGE)];
    const { added, removed } = changedLines(before, after);

    test('goes into no model that was there when the change was made', () => {
      expect(revertLines(STAGE, added, removed, ['Note', 'Stage'])).toBe(STAGE);
    });

    test('goes back into its model under a new name', () => {
      const renamed = (source: string) => source.replace('Note', 'Remark');

      expect(revertLines(renamed(after), added, removed, ['Note', 'Stage'])).toBe(renamed(before));
    });
  });

  describe('a change that gave a model a new name', () => {
    const attempt = RUN_WITHOUT_MINUTES.replace('Run', 'Attempt');

    test('gives the old name and field back below a model that was added on top since', () => {
      expect(revertAfterEdit(sourceOf(RUN, STAGE), sourceOf(attempt, STAGE), sourceOf(LESSON, attempt, STAGE))).toBe(sourceOf(LESSON, RUN, STAGE));
    });

    test('gives the old name back below the blank line of a model that was deleted above it', () => {
      const [before, after] = [sourceOf(LESSON, 'type Goal = string', RUN_WITHOUT_MINUTES), sourceOf('type Aim = string', RUN)];

      expect(revertAfterEdit(before, after, after)).toBe(before);
    });

    test('gives the old first line back under its comment', () => {
      const [before, after] = [sourceOf(LESSON, `// the aim\n${STAGE}`, RUN), sourceOf(LESSON, 'type Stage = string', RUN)];

      expect(revertAfterEdit(before, after, after)).toBe(before);
    });

    test('leaves the old name and field out when the model was deleted since', () => {
      const { added, removed } = changedLines(sourceOf(RUN, STAGE), sourceOf(attempt, STAGE));

      expect(revertLines(STAGE, added, removed, ['Run', 'Attempt', 'Stage'])).toBe(STAGE);
    });

    test('leaves a still newer name', () => {
      const { added, removed } = changedLines(sourceOf(RUN, STAGE), sourceOf(attempt, STAGE));
      const newest = (source: string) => source.replace(/Run|Attempt/, 'Try');

      expect(revertLines(newest(sourceOf(attempt, STAGE)), added, removed, ['Run', 'Attempt', 'Stage'])).toBe(newest(sourceOf(RUN, STAGE)));
    });
  });

  test('takes out an added model that was moved to the end', () => {
    const reverted = revertAfterEdit(sourceOf(RUN, STAGE), sourceOf(RUN, LESSON, STAGE), sourceOf(RUN, STAGE, LESSON));

    expect(reverted.trimEnd()).toBe(sourceOf(RUN, STAGE));
  });

  test('changes nothing when the added model is deleted already', () => {
    expect(revertAfterEdit(sourceOf(RUN, STAGE), sourceOf(RUN, LESSON, STAGE), sourceOf(RUN, STAGE))).toBe(sourceOf(RUN, STAGE));
  });

  test('puts a removed model back between its neighbours', () => {
    const edited = sourceOf(RUN, STAGE.replace('model: string', 'model: Model'));

    expect(revertAfterEdit(sourceOf(RUN, LESSON, STAGE), sourceOf(RUN, STAGE), edited)).toBe(sourceOf(RUN, LESSON, STAGE.replace('model: string', 'model: Model')));
  });

  test('puts a removed model at the end when all around it is gone', () => {
    expect(revertAfterEdit(sourceOf(RUN, LESSON), RUN, 'type Outcome = "merged"')).toBe(sourceOf('type Outcome = "merged"', LESSON));
  });

  test('takes a first proposal out of a sketch that was empty', () => {
    expect(revertAfterEdit('', sourceOf(RUN, STAGE), sourceOf(RUN, STAGE, LESSON)).trim()).toBe(LESSON);
  });

  test('changes nothing in an emptied source', () => {
    expect(revertAfterEdit(sourceOf(RUN), sourceOf(RUN, LESSON), '')).toBe('');
  });
});

describe('locateAddedLines', () => {
  const { added } = changedLines(sourceOf(RUN, STAGE), sourceOf(RUN, LESSON, STAGE));

  test('finds the added lines after lines were added above them', () => {
    expect(locateAddedLines(sourceOf('type Outcome = "merged"', RUN, LESSON, STAGE), added)).toEqual([8, 9, 10, 11, 12]);
  });

  test('skips an added line that is gone', () => {
    expect(locateAddedLines(sourceOf(RUN, LESSON.replace('  id: string\n', ''), STAGE), added)).toEqual([6, 7, 8, 9]);
  });

  test('finds the end of an added model past many lines typed into it', () => {
    const typed = Array.from({ length: 12 }, (_, index) => `  field${index}: string`).join('\n');
    const edited = sourceOf(RUN, LESSON.replace('  text: string', `  text: string\n${typed}`), STAGE);

    expect(locateAddedLines(edited, added)).toEqual([6, 7, 8, 21, 22]);
  });

  test('never throws on contexts that match nothing', () => {
    expect(locateAddedLines('}', [{ text: '}', before: ['a', 'b', 'c', 'd'] }])).toEqual([]);
  });
});
