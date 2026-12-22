import { describe, expect, test } from 'bun:test';
import type { ParsedSketch, SketchName } from './@types/ModelLanguageTypes.ts';
import { parseSketch, parseSketches } from './ParseSketch.ts';

/**
 * Pseudocode is read while it is typed: what counts is that good code has no issues, that one mistake gives one issue on
 * the right line, and that no text at all makes it throw.
 */

const LEARNING_LOOP: SketchName = { id: 'loop', name: 'Learning loop', codeName: 'LearningLoop', modelNames: ['Run', 'Lesson'] };
const LOG: SketchName = { id: 'log', name: 'Log', codeName: 'Log', modelNames: ['Lesson'] };

const COMPLETE_SOURCE = `interface Run extends Base<string> {
  id: string; readonly stages: Stage[]
  outcome?: "merged" | 'reverted' | null
  [key: string]: { deep: Run | null, pair: [Stage, number] }
}

type Base = { at: Date } & (Stage | 3)[]

enum Stage { Design = "design", Build }

export type LessonUse =
  | Map<string, Run>  // by id
  | ?`;

function issueKinds({ issues }: ParsedSketch): string[] {
  return issues.map(({ line, reason }) => `${line} ${reason.kind}`);
}

describe('parseSketch', () => {
  test('reads complete code without issues', () => {
    const parsed = parseSketch(COMPLETE_SOURCE);

    expect(parsed.issues).toEqual([]);
    expect(parsed.models).toEqual([
      { name: 'Run', line: 0, start: 0, endLine: 4, end: 1, fieldCount: 4 },
      { name: 'Base', line: 6, start: 0, endLine: 6, end: 40, fieldCount: 1 },
      { name: 'Stage', line: 8, start: 0, endLine: 8, end: 39, fieldCount: 2 },
      { name: 'LessonUse', line: 10, start: 0, endLine: 12, end: 5, fieldCount: 0 },
    ]);
  });

  test('reads words with commas in an enum as its entries', () => {
    const { models, issues, lines } = parseSketch('enum Color {\n  Red, Green, Blue\n  a color has a name\n}');

    expect(models).toMatchObject([{ name: 'Color', fieldCount: 3 }]);
    expect(issues).toEqual([]);
    expect(lines.map((tokens) => tokens.some(({ kind }) => kind === 'said'))).toEqual([false, false, true, false]);
  });

  test('takes the value of an entry for no entry, and a quoted name for one', () => {
    const { models, fields } = parseSketch('enum Access {\n  Read = 1, Write = Other.Write\n  Both = Read | Write,\n  "read-only", All = (Read |\n    Write)\n  None\n}');

    expect(models).toMatchObject([{ name: 'Access', fieldCount: 6 }]);
    expect(fields.map(({ line, start, endLine, end }) => [line, start, endLine, end])).toEqual([[1, 2, 1, 10], [1, 12, 1, 31], [2, 2, 2, 21], [3, 2, 3, 13], [3, 15, 4, 10], [5, 2, 5, 6]]);
  });

  test.each<[string, string[]]>([
    ['', []],
    ['interface datamodel {\n  key: "value"\n}', []],
    ['interface A { type: string; readonly id?: number; readonly: boolean }', []],
    ['interface A {\n  low: -1 | -2.5\n  quote: "say \\"a\\"" | \'it\\\'s\'\n}', []],
    ['type S = "a";', []],
    ['type S =\n  | "a"\n  | "b"', []],
    ['interface A {\n  x:\n    | "a"\n    | "b"\n}', []],
    ['a lesson has a title and a source', []],
    ['interface Lesson {\n  a lesson can replace an older one\n}', []],
    ['interface A {\n  loops number\n}', ['1 missingColon']],
    ['interface A {\n  x:\n  y: "a"\n}', ['1 missingType']],
    ['interface A {\n  x: string |\n}', ['1 missingType']],
    ['interface A {\n  x: string |\n  y: number\n}', ['1 missingType']],
    ['interface A {\n  x: string number\n}', ['1 unexpectedText']],
    ['interface A {\n  b: string\n  b: string', ['0 neverClosed', '2 repeatedField']],
    ['interface A {\n  a: string\n\ninterface C { d: A }', ['0 neverClosed']],
    ['interface A {}\ninterface A {}', ['1 repeatedModel']],
    ['type S = "a" | "b', ['0 quoteNeverClosed']],
    ['type M = Map<string, number', ['0 neverClosed']],
    ['type M =\n\ninterface B {}', ['0 missingType']],
    ['interface {\n  a: string\n}', ['0 missingModelName']],
    ['type A {\n  a: string\n}', ['0 missingEquals']],
    ['interface A = {\n  a: string\n}', ['0 unexpectedText']],
    ['interface Box<T> {\n  a: string\n}', ['0 unexpectedText']],
    ['interface A\n\ninterface B {}', ['0 missingBrace']],
    ['}', ['0 closesNothing']],
    ['title: string', ['0 startsWithoutKeyword']],
    ['interface A {\n  b: strng\n}', ['1 unknownType']],
    ['interface A {\n  b: Person\n}', ['1 notModelledYet']],
  ])('finds in %j just what is wrong', (source, kinds) => {
    expect(issueKinds(parseSketch(source))).toEqual(kinds);
  });

  test('leads references to other sketches home, or says what is missing', () => {
    const parsed = parseSketch('interface A {\n  a: Run\n  b: Lesson\n  c: LearningLoop.Run[]\n  d: Nope.Run\n  e: Log.Run\n  f: LearningLoop.\n}', [LEARNING_LOOP, LOG]);

    expect(issueKinds(parsed)).toEqual(['1 modelledElsewhere', '2 modelledElsewhere', '4 unknownSketch', '5 notInSketch', '6 missingReferencedModel']);
    expect(parsed.issues[1]?.fixes.map((fix) => fix.edit)).toEqual([
      { line: 2, start: 5, end: 5, text: 'LearningLoop.' },
      { line: 2, start: 5, end: 5, text: 'Log.' },
    ]);
    expect(parsed.sketchReferences[0]?.modelToken.home).toEqual(LEARNING_LOOP);
  });

  test('names open points by their full path, with the comment beside them', () => {
    const { openPoints } = parseSketch('interface Lesson {\n  keepFor: ?  // days, or forever\n  source: {\n    kind: string | ?\n  }\n  [key: string]: ?\n}\n\ntype Outcome = ?');

    expect(openPoints).toEqual([
      { line: 1, path: 'Lesson.keepFor', note: 'days, or forever' },
      { line: 3, path: 'Lesson.source.kind', note: null },
      { line: 5, path: 'Lesson[key]', note: null },
      { line: 8, path: 'Outcome', note: null },
    ]);
  });

  test('keeps the error colour on a token that has a hint too', () => {
    const { lines } = parseSketch('interface A {\n  b: Person\n  c: Person |\n}');
    const [, , separator] = lines[2]?.filter(({ kind }) => kind === 'punctuation' || kind === 'reference') ?? [];

    expect(separator).toMatchObject({ text: '|', issue: 'error' });
  });

  test('never throws and never loses a character, at any point of typing', () => {
    for (let end = 0; end <= COMPLETE_SOURCE.length; end++) {
      for (const source of [COMPLETE_SOURCE.slice(0, end), COMPLETE_SOURCE.slice(end), COMPLETE_SOURCE.slice(0, end) + COMPLETE_SOURCE.slice(end + 1)]) {
        expect(parseSketch(source).lines.map((tokens) => tokens.map(({ text }) => text).join('')).join('\n')).toBe(source);
      }
    }
  });

  test.each(['{', '(', '[', 'a:{', 'Map<', '|', '?', '"', '\u{1F600}', '\u2028'])('never throws on ten thousand times %j', (text) => {
    expect(() => parseSketch(`type A = ${text.repeat(10_000)}`)).not.toThrow();
  });
});

describe('parseSketches', () => {
  test('reads each sketch against the others, not against itself', () => {
    const parsedSketches = parseSketches([
      { id: 'loop', name: 'Learning loop', codeName: 'LearningLoop', source: 'interface Lesson { log: Entry }' },
      { id: 'log', name: 'Log', codeName: 'Log', source: 'interface Entry { lesson: LearningLoop.Lesson; previous: Log.Entry }' },
    ]);

    expect([...parsedSketches.values()].map(issueKinds)).toEqual([['0 modelledElsewhere'], ['0 unknownSketch']]);
  });
});
