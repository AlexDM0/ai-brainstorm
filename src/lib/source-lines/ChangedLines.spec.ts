import { describe, expect, spyOn, test } from 'bun:test';
import { changedLines } from './ChangedLines.ts';
import { locateAddedLines, revertLines } from './RevertLines.ts';
import { createSeededRandom } from './testing/SeededRandom.ts';
import { NestingUtil } from './utils/NestingUtil.ts';

/**
 * The promise that matters: a change can always be taken back exactly while nobody edited after it. Random sources from
 * very few different lines are the hard case, since `}` and `id: string` then have look-alikes everywhere.
 */

const REPEATED_LINES = ['interface A {', 'interface B {', '  id: string', '  text: string', '  at: {', '}', '', '\r'];
const RANDOM_ROUNDS = 4000;
const LONGEST_RANDOM_SOURCE_LINES = 14;

function randomLines(random: (limit: number) => number, vocabularySize: number): string[] {
  return Array.from({ length: random(LONGEST_RANDOM_SOURCE_LINES) }, () => REPEATED_LINES[random(vocabularySize)] ?? '');
}

function takeBack(before: string, after: string): string {
  const { added, removed } = changedLines(before, after);

  return revertLines(after, added, removed);
}

describe('changedLines', () => {
  test('gives the unchanged lines above a change, nearest last', () => {
    const before = 'interface Run {\n  id: string\n  minutes: number\n}';
    const after = 'interface Run {\n  id: string\n  project: string\n  stages: Stage[]\n}';

    expect(changedLines(before, after)).toEqual({
      added: [
        { text: '  project: string', before: ['interface Run {', '  id: string'] },
        { text: '  stages: Stage[]', before: ['interface Run {', '  id: string'] },
      ],
      removed: [{ text: '  minutes: number', before: ['interface Run {', '  id: string'] }],
    });
  });

  test('names no line of a model that stayed as it was, also when an added one looks the same', () => {
    const before = 'interface Run {\n  id: string\n}\n\ninterface Stage {\n  id: string\n}';
    const { added, removed } = changedLines(before, `${before.replace('id', 'key')}\n\ninterface Note {\n  id: string\n}`);

    expect(removed).toEqual([{ text: '  id: string', before: ['interface Run {'] }]);
    expect(added.map(({ text }) => text)).toEqual(['  key: string', '', 'interface Note {', '  id: string', '}']);
    expect(added[1]?.before).toContain('interface Stage {');
  });

  test('reaches up to the start of the model', () => {
    const before = 'interface Run {\n  a: string\n  b: string\n  c: string\n  d: string\n  e: string\n}';
    const { added } = changedLines(before, before.replace('\n}', '\n  f: string\n}'));

    expect(added[0]?.before[0]).toBe('interface Run {');
  });

  test('names the model of a line only when its first line changed too', () => {
    const before = 'interface Run {\n  id: string\n  minutes: number\n}';
    const inModelOf = (after: string) => changedLines(before, after).removed.map(({ text, inModel }) => [text, inModel]);

    expect(inModelOf('interface Run {\n  id: string\n}')).toEqual([['  minutes: number', undefined]]);
    expect(inModelOf('interface Attempt {\n  id: string\n  minutes: number\n}')).toEqual([['interface Run {', ['Run', 'Attempt']]]);
    expect(inModelOf('interface Attempt {\n  id: string\n  minutes: number\n')).toEqual([['interface Run {', undefined], ['}', undefined]]);
  });

  test('finds no change between equal sources', () => {
    expect(changedLines('a\nb', 'a\nb')).toEqual({ added: [], removed: [] });
  });

  test('keeps the context short where a few lines are enough', () => {
    const before = Array.from({ length: 50 }, (_, index) => `  field${index}: string`).join('\n');
    const { added } = changedLines(before, `${before}\n  last: string`);

    expect(added.map(({ before: context }) => context.length)).toEqual([4]);
  });

  test('takes in more context where the same few lines occur twice', () => {
    const block = 'a\nb\nc\nd\n';
    const after = `${block}}\n${block}}\nend`;
    const { added } = changedLines(`${block}}\n${block}end`, after);

    expect(added[0]?.before.length).toBeGreaterThan(4);
    expect(locateAddedLines(after, added)).toEqual([9]);
  });

  test.each([
    ['', 'interface A {\n}'],
    ['interface A {\n}', ''],
    ['a\n', 'a'],
    ['a', '\na'],
    ['a\nb', 'x\ny\na\nb'],
    ['a\nb', 'a\nb\nx\n'],
    ['}\n}\n}', '}'],
    ['}', '}\n}\n}'],
    ['a\r\nb\r\n', 'a\r\nc\r\nb\r\n'],
  ])('can be taken back exactly from %j to %j', (before, after) => {
    expect(takeBack(before, after)).toBe(before);
  });

  test('can always be taken back exactly, whatever lines repeat', () => {
    const random = createSeededRandom(20261222);

    for (let round = 0; round < RANDOM_ROUNDS; round++) {
      const vocabularySize = 1 + random(REPEATED_LINES.length);
      const beforeLines = randomLines(random, vocabularySize);
      const afterLines = random(2) ? randomLines(random, vocabularySize) : [...beforeLines];

      for (let edit = random(4); edit > 0; edit--) afterLines.splice(random(afterLines.length + 1), random(3), ...randomLines(random, vocabularySize).slice(0, 3));
      const before = beforeLines.join('\n');
      const after = afterLines.join('\n');
      const { added } = changedLines(before, after);

      expect({ before, after, reverted: takeBack(before, after) }).toEqual({ before, after, reverted: before });
      expect(locateAddedLines(after, added)).toHaveLength(added.length);
    }
  });

  test('counts the brackets of a source with many runs a few times for each run, not for each place', () => {
    const sourceWith = (field: string) => Array.from({ length: 40 }, (_, model) => [`interface Model${model} {`, '  id: string', `  ${field}: {`, '    theme: string', '  }', '}', '']).flat().join('\n');
    const [before, after] = [sourceWith('key'), sourceWith('name')];
    const nestingOf = spyOn(NestingUtil, 'nestingOf');

    try {
      const { added } = changedLines(before, after);

      expect(added).toHaveLength(40);
      expect(nestingOf.mock.calls.length).toBeLessThan(20 * added.length * after.split('\n').length);
    } finally {
      nestingOf.mockRestore();
    }
  });

  test.each([['added', 0], ['removed', 1]] as const)('counts the brackets of a model for each run in it, not those of the whole source, for lines that were %s', (side, sourceIndex) => {
    const sourceWith = (fields: string[]) => Array.from({ length: 40 }, (_, model) => [`interface Model${model} {`, ...fields, '}', '']).flat().join('\n');
    const plain = sourceWith(['  id: string', '  name: string']);
    const wrapped = sourceWith(['  options: {', '  id: string', '  }', '  rest: {', '  name: string', '  }']);
    const nestingOf = spyOn(NestingUtil, 'nestingOf');

    try {
      const changes = sourceIndex === 0 ? changedLines(plain, wrapped) : changedLines(wrapped, plain);

      expect(changes[side]).toHaveLength(160);
      expect(nestingOf.mock.calls.length).toBeLessThan(50 * changes[side].length);
    } finally {
      nestingOf.mockRestore();
    }
  });
});
