import { expect, test } from 'bun:test';
import type { Sketch } from '../../../shared/board.ts';
import { SketchContentUtil } from './SketchContentUtil.ts';

/** Code names change hands between sketches, so a source is carried from one set of names to another in one step. */

const planning: Sketch = { id: 'planning', name: 'Planning', codeName: 'Planning', source: 'type A = Loop.Lesson', changes: [], revision: 1, acceptedEditIds: [] };

test('a name that another sketch took over is not renamed twice', () => {
  const from = new Map([['loop-1', 'Loop'], ['goals', 'Goals']]);
  const to = new Map([['loop-1', 'Goals'], ['goals', 'Loop']]);

  expect(SketchContentUtil.sourceWithCodeNames('type A = Loop.Lesson | Goals.Goal', 'planning', from, to)).toBe('type A = Goals.Lesson | Loop.Goal');
});

test('the own name of the sketch and that of a removed one stay as written', () => {
  const from = new Map([['planning', 'Planning'], ['loop', 'Loop']]);
  const to = new Map([['planning', 'Agenda']]);

  expect(SketchContentUtil.sourceWithCodeNames('type A = Planning.Plan | Loop.Lesson', 'planning', from, to)).toBe('type A = Planning.Plan | Loop.Lesson');
});

test('two sketches that differ only in revision hold the same content', () => {
  expect(SketchContentUtil.isSameContent(planning, { ...planning, revision: 9 })).toBe(true);
  expect(SketchContentUtil.isSameContent(planning, { ...planning, source: '' })).toBe(false);
});
