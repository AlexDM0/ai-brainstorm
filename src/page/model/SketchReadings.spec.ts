import { describe, expect, test } from 'bun:test';
import type { Sketch } from '../../shared/board.ts';
import { outsideReferencesTo, sketchReadings } from './SketchReadings.ts';

/** Sketches are read together, since one can refer to another. The cases that matter are what counts as such a tie. */

function sketchNamed(name: string, source: string): Sketch {
  return { id: name.toLowerCase(), name, codeName: name, source, changes: [], revision: 1, acceptedEditIds: [] };
}

const loop = sketchNamed('Loop', 'interface Lesson {\n}');

describe('sketchReadings', () => {
  test('counts what must be fixed, not what is only worth telling', () => {
    const sketch = sketchNamed('Report', 'interface Page {\n  size number\n  writer: Person\n}');
    const [reading] = sketchReadings([sketch]);
    expect(reading?.parsed.issues.map((issue) => issue.level)).toEqual(['error', 'hint']);
    expect(reading?.errorCount).toBe(1);
  });

  test('reads a reference with the other sketches at hand', () => {
    const report = sketchNamed('Report', 'interface Score {\n  lesson: Loop.Lesson\n}');
    expect(sketchReadings([report])[0]?.errorCount).toBe(1);
    expect(sketchReadings([report, loop])[0]?.errorCount).toBe(0);
  });

  test('keeps the order of the sketches', () => {
    expect(sketchReadings([sketchNamed('Zebra', ''), loop, sketchNamed('Apple', '')]).map(({ sketch }) => sketch.name)).toEqual(['Zebra', 'Loop', 'Apple']);
  });
});

describe('outsideReferencesTo', () => {
  test('names the model that refers, its sketch and what it refers to', () => {
    const report = sketchNamed('Report', 'interface Page {\n}\ninterface Score {\n  lesson: Loop.Lesson\n}');
    expect(outsideReferencesTo('loop', sketchReadings([loop, report]))).toEqual([{ sketchId: 'report', sketchName: 'Report', name: 'Score', target: 'Lesson' }]);
  });

  test('names the right one of two models on a line', () => {
    const report = sketchNamed('Report', 'interface Page {} interface Score { lesson: Loop.Lesson }');
    expect(outsideReferencesTo('loop', sketchReadings([loop, report])).map(({ name }) => name)).toEqual(['Score']);
  });

  test('leaves out a reference to another sketch, and one a sketch makes to itself', () => {
    const own = sketchNamed('Loop', 'interface Lesson {\n  next: Loop.Lesson\n}');
    const report = sketchNamed('Report', 'interface Score {\n  mood: Diary.Mood\n}');
    const diary = sketchNamed('Diary', 'type Mood = string');
    expect(outsideReferencesTo('loop', sketchReadings([own, report, diary]))).toEqual([]);
  });
});
