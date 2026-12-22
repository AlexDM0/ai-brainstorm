import { describe, expect, test } from 'bun:test';
import type { ChangedLine } from './@types/SourceLineTypes.ts';
import { contextOf, contextResemblanceOf, isRightBelowContext, placesThatCanResemble } from './ContextResemblance.ts';
import { LinesAbove } from './LinesAbove.ts';
import { modelBlocks } from './ModelBlocks.ts';
import { createSeededRandom } from './testing/SeededRandom.ts';
import { NestingUtil } from './utils/NestingUtil.ts';
import { SourceLineUtil } from './utils/SourceLineUtil.ts';

/** When a spot counts as the place of a changed line: small edits around it are fine, another block is not. */

const LINE = { text: '  minutes: number', before: ['', 'interface Stage {', '  id: string', '  model: string'] };

function resemblanceBelow(above: string[], isAdded: boolean, line: ChangedLine = LINE): number | null {
  return contextResemblanceOf(contextOf(line), new LinesAbove(SourceLineUtil.toSourceLines(above), above.map(NestingUtil.nestingOf)), above.length, isAdded);
}

describe('isRightBelowContext', () => {
  test('holds when the whole context is right above', () => {
    const lines = SourceLineUtil.toSourceLines(['}', ...LINE.before, '  a: string']);

    expect(isRightBelowContext(LINE, lines, 5)).toBe(true);
    expect(isRightBelowContext(LINE, lines, 6)).toBe(false);
  });

  test('looks past the lines of the change itself', () => {
    const lines = [...SourceLineUtil.toSourceLines(LINE.before), { text: '  a: string', changed: true }];

    expect(isRightBelowContext(LINE, lines, 5)).toBe(true);
  });

  test('knows a short context by the start of the source', () => {
    const lines = SourceLineUtil.toSourceLines(['a', 'a']);

    expect(isRightBelowContext({ text: 'b', before: ['a'] }, lines, 1)).toBe(true);
    expect(isRightBelowContext({ text: 'b', before: ['a'] }, lines, 2)).toBe(false);
  });
});

describe('placesThatCanResemble', () => {
  const placesIn = (texts: string[], line: ChangedLine = LINE) => placesThatCanResemble(contextOf(line), SourceLineUtil.toSourceLines(texts), Array.from({ length: texts.length + 1 }, (_, place) => place), modelBlocks(texts));

  test('leaves every place while the model of the context is there', () => {
    expect(placesIn(['interface Stage {', '  a: string', '}'])).toEqual([0, 1, 2, 3]);
  });

  test('leaves only the places right below the lines of the model when that is gone', () => {
    expect(placesIn(['interface Step {', '  id: string', '  model: string', '  a: string', '}'])).toEqual([3]);
    expect(placesIn(['interface Step {', '  id: string', '}'], { text: '  a: string', before: ['interface Stage {', '  id: string'] })).toEqual([]);
  });

  test('drops no place that contextResemblanceOf would take', () => {
    const random = createSeededRandom(32);
    const pool = ['interface Stage {', 'interface Step {', '  id: string', '  model: string', '}', ''];
    const randomTexts = (longest: number) => Array.from({ length: random(longest) }, () => pool[random(pool.length)] ?? '');
    let dropped = 0;
    let taken = 0;

    for (let round = 0; round < 5000; round++) {
      const line = { text: '  a: string', before: randomTexts(7) };
      const renamed = line.before.map((text) => text.replace('Stage', 'Step'));
      const lines = SourceLineUtil.toSourceLines([...randomTexts(4), ...(random(2) ? renamed : []), ...randomTexts(4)]).map(({ text }) => ({ text, changed: random(6) === 0 }));
      const texts = lines.map(({ text }) => text);
      const linesAbove = new LinesAbove(lines, texts.map(NestingUtil.nestingOf));
      const places = [...lines.keys(), lines.length];
      const left = placesThatCanResemble(contextOf(line), lines, places, modelBlocks(texts));
      const resembling = places.filter((place) => [true, false].some((isAdded) => contextResemblanceOf(contextOf(line), linesAbove, place, isAdded) !== null));

      expect(left).toEqual(expect.arrayContaining(resembling));
      dropped += places.length - left.length;

      if (left.length < places.length) taken += resembling.length;
    }

    expect(dropped).toBeGreaterThan(0);
    expect(taken).toBeGreaterThan(0);
  });
});

describe('contextResemblanceOf', () => {
  test('scores lower the more lines were typed between', () => {
    const near = resemblanceBelow([...LINE.before, '  a: string'], true) ?? 0;
    const far = resemblanceBelow([...LINE.before, '  a: string', '  b: string'], true) ?? 0;

    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
  });

  test('refuses a spot in the next model', () => {
    expect(resemblanceBelow([...LINE.before, '}', '', 'interface Other {'], true)).toBeNull();
  });

  test('counts no bracket in a literal with an escaped quote', () => {
    expect(resemblanceBelow([...LINE.before, String.raw`  quote: "say \"{\""`], true)).not.toBeNull();
  });

  test('refuses a model that shares only one field', () => {
    expect(resemblanceBelow(['', 'interface Lesson {', '  id: string'], true)).toBeNull();
  });

  test('knows the model by its name past many lines typed at its start', () => {
    const typed = Array.from({ length: 6 }, (_, index) => `  field${index}: string`);

    expect(resemblanceBelow(['interface Stage {', ...typed, '  model: string'], false)).not.toBeNull();
    expect(resemblanceBelow(['interface Other {', ...typed, '  model: string'], false)).toBeNull();
  });

  test('takes a model with another name for the same one only when it starts with the same fields', () => {
    expect(resemblanceBelow(['}', '', 'interface Step {', '  id: string', '  model: string'], false)).not.toBeNull();
    expect(resemblanceBelow(['}', '', 'interface Step {', '  key: string', '  id: string', '  model: string'], false)).toBeNull();
  });

  test('knows a line without context by the start of the source', () => {
    expect(resemblanceBelow([], true, { text: 'a', before: [] })).not.toBeNull();
    expect(resemblanceBelow(['interface Other {'], true, { text: 'a', before: [] })).toBeNull();
  });
});
