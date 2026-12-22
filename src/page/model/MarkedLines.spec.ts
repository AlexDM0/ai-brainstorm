import { describe, expect, test } from 'bun:test';
import { changedLines } from '../../lib/source-lines/SourceLinesInterface.ts';
import type { Sketch, SketchChangeState } from '../../shared/board.ts';
import { type LineNote, markedLines } from './MarkedLines.ts';
import { sketchReadings } from './SketchReadings.ts';

/**
 * A line has room for one note, so the cases that matter are lines with more than one thing to tell.
 */

function sketchNamed(name: string, source: string, changes: Sketch['changes'] = []): Sketch {
  const codeName = name.replaceAll(' ', '');

  return { id: codeName.toLowerCase(), name, codeName, source, changes, revision: 1, acceptedEditIds: [] };
}

function changeFrom(before: string, after: string, state: SketchChangeState): Sketch['changes'][number] {
  return { id: 'M1', said: null, about: null, state, result: 'Changes it', ...changedLines(before, after) };
}

function linesOf(sketch: Sketch, others: Sketch[] = []) {
  const readings = sketchReadings([sketch, ...others]);
  const reading = readings[0];

  if (!reading) throw new Error('The sketch was not read');

  return markedLines(reading, readings);
}

const kinds = (sketch: Sketch, others: Sketch[] = []): (LineNote['kind'] | null)[] => linesOf(sketch, others).map((line) => line.note?.kind ?? null);

describe('markedLines', () => {
  test('gives a sentence among the code to User', () => {
    const line = linesOf(sketchNamed('Loop', 'interface Lesson {\n  a lesson can replace an older one\n}'))[1];
    expect(line?.author).toBe('owner');
    expect(line?.note).toEqual({ kind: 'said' });
  });

  test('puts an error before a hint on the same line', () => {
    const line = linesOf(sketchNamed('Loop', 'interface Lesson {\n  source: Person | strng\n}'))[1];
    expect(line?.note?.kind === 'issue' ? line.note.issue.level : null).toBe('error');
  });

  test('marks every line Claude proposed and tells it once per stretch', () => {
    const before = 'interface Lesson {\n  id: string\n}';
    const after = 'interface Lesson {\n  id: string\n  text: string\n  size: number\n}';
    const lines = linesOf(sketchNamed('Loop', after, [changeFrom(before, after, 'proposed')]));
    expect(lines.map((line) => line.author)).toEqual([null, null, 'claude', 'claude', null]);
    expect(lines.map((line) => line.note?.kind ?? null)).toEqual([null, null, 'proposed', null, null]);
  });

  test('keeps the colour of a proposed line that also needs a fix', () => {
    const before = 'interface Lesson {\n}';
    const after = 'interface Lesson {\n  size number\n}';
    const line = linesOf(sketchNamed('Loop', after, [changeFrom(before, after, 'proposed')]))[1];
    expect(line?.author).toBe('claude');
    expect(line?.note?.kind).toBe('issue');
  });

  test('leaves a kept change unmarked', () => {
    const after = 'interface Lesson {\n  text: string\n}';
    expect(linesOf(sketchNamed('Loop', after, [changeFrom('interface Lesson {\n}', after, 'kept')])).map((line) => line.author)).toEqual([null, null, null]);
  });

  test('tells where a reference leads and where a model is used', () => {
    const loop = sketchNamed('Loop', 'interface Lesson {\n  keepFor: ?\n}');
    const report = sketchNamed('Weekly report', 'interface Score {\n  first: Loop.Lesson\n  second: Loop.Lesson\n}');
    expect(kinds(report, [loop])).toEqual([null, 'from', 'from', null]);
    expect(kinds(loop, [report])).toEqual(['usedIn', 'open', null]);
    expect(linesOf(loop, [report])[0]?.note).toEqual({ kind: 'usedIn', sketchNames: ['Weekly report'] });
  });

  test('tells the use of the second model on a line', () => {
    const report = sketchNamed('Weekly report', 'interface Score {\n  first: Loop.Lesson\n}');
    expect(kinds(sketchNamed('Loop', 'interface Run {} interface Lesson {}'), [report])).toEqual(['usedIn']);
  });
});
