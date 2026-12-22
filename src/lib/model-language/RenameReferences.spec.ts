import { describe, expect, test } from 'bun:test';
import { renameReferences } from './RenameReferences.ts';

/** Only the name of the sketch in front of a dot changes: not in quotes, not in longer names, not as a model or field. */

describe('renameReferences', () => {
  test.each([
    ['a: Loop.Lesson | Loop.Run[]', 'a: Cycle.Lesson | Cycle.Run[]'],
    ['a: Loop . Lesson', 'a: Cycle . Lesson'],
    ['a: Lesson // see Loop.Lesson', 'a: Lesson // see Cycle.Lesson'],
    ['every Loop.Lesson has a title', 'every Cycle.Lesson has a title'],
    ['a: "Loop.Lesson" | \'Loop.Run\' | Loop.Run', 'a: "Loop.Lesson" | \'Loop.Run\' | Cycle.Run'],
    ['a: "Loop.Lesson', 'a: "Loop.Lesson'],
    ['a: MyLoop.Lesson | Loops.Lesson | Other.Loop.Lesson', 'a: MyLoop.Lesson | Loops.Lesson | Other.Loop.Lesson'],
    ['Loop: Loop', 'Loop: Loop'],
  ])('turns %j into %j', (source, renamed) => {
    expect(renameReferences(`${source}\r\n`, 'Loop', 'Cycle')).toBe(`${renamed}\r\n`);
  });

  test('leaves the quotes in a list of entries alone', () => {
    const source = 'enum Kind {\n  Run, Stage, Lesson = "Loop.Lesson"\n}';
    expect(renameReferences(source, 'Loop', 'Cycle')).toBe(source);
  });

  test('takes names with special characters literally', () => {
    expect(renameReferences('a: $Loop.Run', '$Loop', '$$1')).toBe('a: $$1.Run');
  });
});
