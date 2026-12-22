import { expect, test } from 'bun:test';
import type { JsonValue } from '../@types/FieldCheckTypes.ts';
import { type FieldCheck, FieldCheckUtil } from './FieldCheckUtil.ts';

/** JSON holds exactly the type it holds: a number in quotes is a text, and a list of one text is no text. */

const VALUES: (JsonValue | undefined)[] = [undefined, null, 'x', '', '5', 5, 0, -1, 1.5, true, false, [], ['x'], {}];
const takenBy = (check: FieldCheck) => VALUES.filter((value) => check(value, 'field') === null);

test('each check takes only values of its own type', () => {
  expect(takenBy(FieldCheckUtil.text)).toEqual(['x', '', '5']);
  expect(takenBy(FieldCheckUtil.number)).toEqual([5, 0, -1, 1.5]);
  expect(takenBy(FieldCheckUtil.wholeNumber)).toEqual([5, 0]);
  expect(takenBy(FieldCheckUtil.trueOrFalse)).toEqual([true, false]);
  expect(takenBy(FieldCheckUtil.oneOf(['x', 'y']))).toEqual(['x']);
  expect(takenBy(FieldCheckUtil.listOf(FieldCheckUtil.text))).toEqual([[], ['x']]);
  expect(takenBy(FieldCheckUtil.objectWith({}))).toEqual([{}]);
});

test('a number that JSON cannot hold is no number', () => {
  expect(FieldCheckUtil.number(JSON.parse('1e999'), 'field')).toEqual({ field: 'field', expected: { kind: 'number' } });
});

test('a field that may be absent takes no null, and an optional one does', () => {
  expect(takenBy(FieldCheckUtil.absentOr(FieldCheckUtil.trueOrFalse))).toEqual([undefined, true, false]);
  expect(takenBy(FieldCheckUtil.optional(FieldCheckUtil.trueOrFalse))).toEqual([undefined, null, true, false]);
});

test('the first problem is named by its place, also deep inside', () => {
  const check = FieldCheckUtil.objectWith({ ideas: FieldCheckUtil.listOf(FieldCheckUtil.objectWith({ label: FieldCheckUtil.text })) });

  expect(check({ ideas: [{ label: 'Outcomes' }, { label: 5 }, {}] }, '')).toEqual({ field: 'ideas[1].label', expected: { kind: 'text' } });
  expect(check({ ideas: ['Outcomes'] }, 'board')).toEqual({ field: 'board.ideas[0]', expected: { kind: 'object' } });
  expect(check([], '')).toEqual({ field: '', expected: { kind: 'object' } });
});

test('a field without a check may hold anything, and a field that every object has counts as missing', () => {
  expect(FieldCheckUtil.objectWith({ label: FieldCheckUtil.text })({ label: 'Outcomes', mood: [5] }, '')).toBeNull();
  expect(FieldCheckUtil.objectWith({ toString: FieldCheckUtil.text })({}, '')).toEqual({ field: 'toString', expected: { kind: 'text' } });
});
