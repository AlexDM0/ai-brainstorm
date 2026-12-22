import { describe, expect, test } from 'bun:test';
import { commonLines } from './CommonLines.ts';
import { mergeSources } from './MergeSources.ts';
import { createSeededRandom } from './testing/SeededRandom.ts';

/**
 * User and Claude edit one sketch at the same time. Edits to different lines both survive, new models on the same spot
 * too, and only where both changed one line does `mine` win.
 */

const BASE = 'interface Run {\n  id: string\n  project: string\n  minutes: number\n}\n\ninterface Stage {\n  id: string\n}';
const LINES = ['a', 'b', '}', ''];
const RANDOM_ROUNDS = 2000;

type Random = ReturnType<typeof createSeededRandom>;

/** Starts with a letter: a base of blank lines only is merged as an empty sketch. */
function randomBase(random: Random): string[] {
  return ['a', ...Array.from({ length: random(10) }, () => LINES[random(LINES.length)] ?? '')];
}

function withInsertions(random: Random, lines: string[], insertionAt: (index: number) => string[]): string[] {
  return lines.flatMap((line, index) => (random(3) ? [line] : [line, ...insertionAt(index)]));
}

function countOf(line: string, lines: string[]): number {
  return lines.filter((other) => other === line).length;
}

describe('mergeSources', () => {
  test('takes the only side that changed', () => {
    const changed = BASE.replace('project', 'projectName');

    expect(mergeSources(BASE, BASE, changed)).toBe(changed);
    expect(mergeSources(BASE, changed, BASE)).toBe(changed);
    expect(mergeSources(BASE, changed, changed)).toBe(changed);
  });

  test('keeps edits to different models', () => {
    const mine = BASE.replace('  project: string\n', '');
    const theirs = `${BASE.slice(0, -1)}  model: string\n}`;

    expect(mergeSources(BASE, mine, theirs)).toBe(`${mine.slice(0, -1)}  model: string\n}`);
  });

  test('keeps edits to neighbouring lines', () => {
    const mine = BASE.replace('project: string', 'project: Project');
    const theirs = BASE.replace('minutes: number', 'minutes: number | null');

    expect(mergeSources(BASE, mine, theirs)).toBe(mine.replace('minutes: number', 'minutes: number | null'));
  });

  test('lets mine win on a line both changed, and keeps the rest of theirs', () => {
    const mine = BASE.replace('project: string', 'project: Project');
    const theirs = BASE.replace('project: string', 'project: number').replace('minutes: number', 'minutes: Duration');

    expect(mergeSources(BASE, mine, theirs)).toBe(mine.replace('minutes: number', 'minutes: Duration'));
  });

  test('keeps both models that were added at the end', () => {
    const lesson = '\n\ninterface Lesson {\n  text: string\n}';
    const person = '\n\ninterface Person {\n  name: string\n}';

    expect(mergeSources(BASE, BASE + lesson, BASE + person)).toBe(BASE + lesson + person);
  });

  test('keeps both sides of an empty sketch, a blank line between', () => {
    expect(mergeSources('', 'type A = string', 'type B = number\n')).toBe('type A = string\n\ntype B = number\n');
  });

  test('adds a line once when one side has it and more', () => {
    expect(mergeSources('a\nb', 'a\nx\nb', 'a\nx\ny\nb')).toBe('a\nx\ny\nb');
    expect(mergeSources('a\nb', 'a\nx\ny\nb', 'a\nx\nb')).toBe('a\nx\ny\nb');
  });

  test('keeps a field that also stands in a model the other side added', () => {
    const theirs = 'interface Lesson {\n  author: Person\n}\n\ninterface Person {\n  name: string\n}';

    expect(mergeSources('interface Lesson {', 'interface Lesson {\n  name: string', theirs)).toBe(theirs.replace('Lesson {\n', 'Lesson {\n  name: string\n'));
  });

  test('keeps what they added beside a field both changed', () => {
    const mine = BASE.replace('minutes: number', 'minutes: Duration');
    const theirs = BASE.replace('  minutes: number', '  owner: Person\n  minutes: bigint\n  cost: number');

    expect(mergeSources(BASE, mine, theirs)).toBe(BASE.replace('  minutes: number', '  owner: Person\n  minutes: Duration\n  cost: number'));
  });

  test('keeps a line they added inside what mine deleted', () => {
    expect(mergeSources('a\nb\nc\nd', 'a\nd', 'a\nb\nx\nc\nd')).toBe('a\nx\nd');
  });

  test('keeps the lines around a line mine added inside what they deleted', () => {
    expect(mergeSources('a\nb\nc\nd', 'a\nb\nx\nc\nd', 'a\nd')).toBe('a\nb\nx\nc\nd');
  });

  test('leaves their replacement out whole when mine added a line inside what it replaces', () => {
    expect(mergeSources('{\n  one\n  two\n}', '{\n  one\n  mid\n  two\n}', '{\n  old\n}')).toBe('{\n  one\n  mid\n  two\n}');
    expect(mergeSources('interface A {\n  x: string\n}', 'interface A {\n  x: string\n  y: string\n}', '')).toBe('interface A {\n  x: string\n  y: string\n}');
  });

  test('leaves their replacement out whole when mine changed a line that it replaces', () => {
    expect(mergeSources('{\n  one\n  two\n}', '{\n  one\n  2\n}', '{\n  old\n}')).toBe('{\n  one\n  2\n}');
  });

  test('applies their replacement when mine changed other lines, and puts a line added below it below it', () => {
    expect(mergeSources('{\n  one\n  two\n}\nend', '{\n  one\n  two\n}\nlast', '{\n  old\n}\nend')).toBe('{\n  old\n}\nlast');
    expect(mergeSources('{\n  one\n  two\n}', '{\n  one\n  two\n  mid\n}', '{\n  old\n}')).toBe('{\n  old\n  mid\n}');
  });

  test('keeps a line they added inside what mine replaced', () => {
    expect(mergeSources('{\n  one\n  two\n}', '{\n  new\n}', '{\n  one\n  mid\n  two\n}')).toBe('{\n  new\n  mid\n}');
  });

  test('keeps a field in its own model when the other side adds a model that looks the same', () => {
    const base = 'interface Run {\n  id: string\n}\n\ninterface Stage {\n  id: string\n}';
    const withUser = base.replace(/\}$/, '  user: string\n}');
    const withNote = `${base.replace('id', 'key')}\n\ninterface Note {\n  id: string\n}`;
    const merged = 'interface Run {\n  key: string\n}\n\ninterface Stage {\n  id: string\n  user: string\n}\n\ninterface Note {\n  id: string\n}';

    expect(mergeSources(base, withUser, withNote)).toBe(merged);
    expect(mergeSources(base, withNote, withUser)).toBe(merged);
  });

  test('keeps a changed model when they replace it by another one, and adds theirs', () => {
    const base = 'interface Run {\n  id: string\n}';
    const mine = 'interface Run {\n  id: string\n  user: string\n}';
    const theirs = 'interface Note {\n  id: string\n  text: string\n}';
    const merged = mergeSources(base, mine, theirs);

    expect(merged).toContain(mine);
    expect(merged).toContain(theirs);
  });

  describe('a model that one side deleted', () => {
    const [run, stage] = BASE.split('\n\n');
    const goal = 'interface Goal {\n  aim: string\n}';
    const base = `${BASE}\n\n${goal}`;
    const changedStage = 'interface Stage {\n  id: string\n  user: string\n}';
    const withUser = base.replace(stage ?? '', changedStage);

    test.each([
      ['a field was added', changedStage],
      ['a field was changed', 'interface Stage {\n  id: number\n}'],
      ['it got a new name', 'interface Step {\n  id: string\n}'],
    ])('stays whole when on the other side %s', (_, changed) => {
      const withChange = base.replace(stage ?? '', changed);
      const withoutStage = `${run}\n\n${goal}`;

      expect(mergeSources(base, withoutStage, withChange)).toBe(withChange);
      expect(mergeSources(base, withChange, withoutStage)).toBe(withChange);
    });

    test('stays alone when the models beside it were deleted too', () => {
      expect(mergeSources(base, '', withUser).trim()).toBe(changedStage);
      expect(mergeSources(base, withUser, run ?? '')).toBe(`${run}\n\n${changedStage}`);
    });

    test('is deleted when the other side changed only other models', () => {
      const withAim = base.replace('aim: string', 'aim: Aim');
      const expected = `${run}\n\n${goal.replace('aim: string', 'aim: Aim')}`;

      expect(mergeSources(base, `${run}\n\n${goal}`, withAim)).toBe(expected);
      expect(mergeSources(base, withAim, `${run}\n\n${goal}`)).toBe(expected);
    });

    test('stays deleted in an undo when mine deleted it', () => {
      expect(mergeSources(base, `${run}\n\n${goal}`, withUser, { deletedByMine: 'staysDeleted' })).toBe(`${run}\n\n${goal}`);
      expect(mergeSources(base, withUser, `${run}\n\n${goal}`, { deletedByMine: 'staysDeleted' })).toBe(withUser);
    });

    test('takes a change along when the other side moved it', () => {
      const moved = `${stage}\n\n${run}\n\n${goal}`;
      const expected = `${changedStage}\n\n${run}\n\n${goal}`;

      expect(mergeSources(base, moved, withUser)).toBe(expected);
      expect(mergeSources(base, withUser, moved)).toBe(expected);
    });

    test.each([
      ['moved it', (typed: string) => `${typed}\n\n${run}\n\n${goal}`],
      ['deleted it', () => `${run}\n\n${goal}`],
    ])('keeps what mine typed in it beside a bracket too many when theirs %s', (_, theirsWith) => {
      expect(mergeSources(base, base.replace(stage ?? '', 'interface Stage {\n  id: string\n  user: string}\n}'), theirsWith(stage ?? ''))).toContain('  user: string}');
    });
  });

  describe('a line that one side moved', () => {
    const modelWith = (...fields: string[]) => ['interface Run {', ...fields.map((field) => `  ${field}`), '}'].join('\n');
    const base = modelWith('id: string', 'key: string', 'text: string', 'at: string');

    test('stays where mine has it when mine changed the line that it replaces', () => {
      const mine = modelWith('id: string', 'key: string', 'text: number', 'at: string');

      expect(mergeSources(base, mine, modelWith('key: string', 'id: string', 'at: string'))).toBe(mine);
    });

    test('is there once when mine added a line between those that moved', () => {
      const [longBase, mine] = [[], ['user: string']].map((added) => modelWith('id: string', ...added, 'key: string', 'text: string', 'at: string', 'size: string'));

      expect(mergeSources(longBase ?? '', mine ?? '', modelWith('text: string', 'at: string', 'size: string', 'id: string', 'key: string'))).toBe(mine ?? '');
    });

    test('is there once when mine changed it or moved it too, and what they added beside it stays', () => {
      const theirs = modelWith('key: string', 'text: string', 'at: string', 'id: string', 'user: string');

      expect(mergeSources(base, base.replace('id: string', 'id: number'), theirs)).toBe(modelWith('id: number', 'key: string', 'text: string', 'at: string', 'user: string'));
      expect(mergeSources(base, modelWith('key: string', 'text: string', 'id: string', 'at: string'), theirs)).toBe(modelWith('key: string', 'text: string', 'id: string', 'at: string', 'user: string'));
    });

    test('stays at its new place when mine deleted it', () => {
      const theirs = modelWith('key: string', 'text: string', 'at: string', 'id: string');

      expect(mergeSources(base, modelWith('key: string', 'text: string', 'at: string'), theirs)).toBe(theirs);
    });

    test('goes along with the model that it is the comment of when mine typed a blank line above it', () => {
      const [run, stage] = BASE.split('\n\n');
      const stageWithComment = `// about Stage\n${stage}`;
      const theirs = `${stageWithComment}\n\n${run}`;

      expect(mergeSources(`${run}\n\n${stageWithComment}`, `${run}\n\n\n${stageWithComment}`, theirs).trimEnd()).toBe(theirs);
    });
  });

  test('keeps a model that theirs moved to where mine deleted a blank line', () => {
    const [run, note, goal] = ['Run', 'Note', 'Goal'].map((name) => `interface ${name} {\n  about${name}: string\n}`);
    const merged = mergeSources(`${run}\n\n\n\n${note}\n\n${goal}`, `${run}\n\n\n${note}\n\n${goal}`, `${run}\n\n${goal}\n${note}`);

    expect(merged.split('\n').filter((line) => line.trim())).toEqual(`${run}\n${goal}\n${note}`.split('\n'));
  });

  test('puts one blank line between two models that it puts side by side, and keeps those that a side typed', () => {
    const typed = BASE.replace('\n\n', '\n\n\n\n');

    expect(mergeSources('type A = 1', 'type A = 1\n\ntype B = 1', 'type A = 1\ntype C = 1')).toBe('type A = 1\n\ntype B = 1\n\ntype C = 1');
    expect(mergeSources(BASE, typed, BASE.replace('minutes: number', 'minutes: bigint'))).toBe(typed.replace('minutes: number', 'minutes: bigint'));
  });

  test('takes a model whole from mine when their edits do not fit in it any more', () => {
    const block = 'type Stage = {\n  id: string\n}';
    const withUser = 'type Stage = {\n  id: string\n  user: string\n}';

    expect(mergeSources(block, 'type Stage = string', withUser)).toBe('type Stage = string');
    expect(mergeSources(block, withUser, 'type Stage = string')).toBe(withUser);
    expect(mergeSources('type Stage = string', 'type Stage = number', withUser)).toBe('type Stage = number');
  });

  test.each([['one field','  id: string\n'], ['no field', '']])('adds a field to a model with %s that the other side only renamed', (_, field) => {
    const sourceOf = (name: string, added = '') => `interface ${name} {\n${field}${added}}\n\ninterface Stage {\n  id: string\n}`;
    const withUser = sourceOf('Run', '  user: string\n');
    const merged = sourceOf('Attempt', '  user: string\n');

    expect(mergeSources(sourceOf('Run'), sourceOf('Attempt'), withUser)).toBe(merged);
    expect(mergeSources(sourceOf('Run'), withUser, sourceOf('Attempt'))).toBe(merged);
  });

  test('adds a field to a model that the other side renamed', () => {
    const renamed = BASE.replace('interface Run', 'interface Attempt');
    const withOwner = BASE.replace('  project: string', '  project: string\n  owner: Person');
    const merged = renamed.replace('  project: string', '  project: string\n  owner: Person');

    expect(mergeSources(BASE, renamed, withOwner)).toBe(merged);
    expect(mergeSources(BASE, withOwner, renamed)).toBe(merged);
  });

  test('keeps a field typed at the end of an unclosed model above the model added below it', () => {
    const base = 'interface Run {\n  id: string';

    expect(mergeSources(base, `${base}\ninterface Note {\n}`, `${base}\n  user: string`)).toBe(`${base}\n  user: string\ninterface Note {\n}`);
  });

  test('loses and doubles no line of two sides that only add, whatever models they leave half typed', () => {
    const random = createSeededRandom(20261228);
    const typed = ['interface A {', 'interface B {', '  id: string', '}', '', 'type C = string'];
    const oneTyped = () => typed[random(typed.length)] ?? '';

    for (let round = 0; round < RANDOM_ROUNDS; round++) {
      const base = ['interface A {', ...Array.from({ length: random(10) }, oneTyped)];
      const mine = withInsertions(random, base, (index) => [`  mine${index}: string`, oneTyped()]);
      const theirs = withInsertions(random, base, (index) => [`  theirs${index}: string`, oneTyped()]);
      const merged = mergeSources(base.join('\n'), mine.join('\n'), theirs.join('\n')).split('\n');

      expect({ base, mine, theirs, merged, kept: commonLines(mine, merged).length }).toEqual({ base, mine, theirs, merged, kept: mine.length });
      expect({ base, mine, theirs, merged, kept: commonLines(theirs, merged).length }).toEqual({ base, mine, theirs, merged, kept: theirs.length });
      expect(merged.length).toBeLessThanOrEqual(mine.length + theirs.length - base.length);
    }
  });

  test('never loses a line that mine added, nor one that theirs only added, with lines unique per side', () => {
    const random = createSeededRandom(20261223);

    for (let round = 0; round < RANDOM_ROUNDS; round++) {
      const base = randomBase(random);
      const adding = withInsertions(random, base, (index) => [`adding${index}`]);
      const deleting = withInsertions(random, base, (index) => [`deleting${index}`]).filter((line) => line.startsWith('deleting') || random(3));
      const mergedFrom = (mine: string[], theirs: string[]) => mergeSources(base.join('\n'), mine.join('\n'), theirs.join('\n')).split('\n');
      const added = (lines: string[]) => lines.filter((line) => /^(adding|deleting)/.test(line)).sort();

      expect({ base, adding, deleting, kept: added(mergedFrom(deleting, adding)) }).toEqual({ base, adding, deleting, kept: added([...adding, ...deleting]) });
      expect({ base, adding, deleting, kept: added(mergedFrom(adding, deleting)) }).toEqual({ base, adding, deleting, kept: expect.arrayContaining(added(adding)) });
    }
  });

  test('has each repeated line at least as often as each side has it', () => {
    const random = createSeededRandom(20261224);
    const repeatedLines = () => Array.from({ length: 1 + random(4) }, () => LINES[random(LINES.length)] ?? '');

    for (let round = 0; round < RANDOM_ROUNDS; round++) {
      const base = randomBase(random);
      const mine = withInsertions(random, base, repeatedLines);
      const theirs = withInsertions(random, base, repeatedLines);
      const merged = mergeSources(base.join('\n'), mine.join('\n'), theirs.join('\n')).split('\n');

      for (const line of LINES) {
        const needed = Math.max(countOf(line, mine), countOf(line, theirs));

        expect({ base, mine, theirs, merged, line, enough: countOf(line, merged) >= needed }).toEqual({ base, mine, theirs, merged, line, enough: true });
        // Both sides hold every line in order, not just often enough.
        expect(commonLines(mine, merged)).toHaveLength(mine.length);
        expect(commonLines(theirs, merged)).toHaveLength(theirs.length);
      }
    }
  });
});
