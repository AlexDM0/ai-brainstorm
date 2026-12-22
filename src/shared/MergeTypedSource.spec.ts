import { expect, test } from 'bun:test';
import { mergeTypedSource, mergeUnlessClash, sourceOnPage } from './MergeTypedSource.ts';

/** User deletes and types while Claude adds lines at the same place. Only one of them can be asked again: Claude. */

const GOALS = 'type Unit = 1\ninterface Goal {\n  text: string\n}\ntype Skill = 1';

test('keeps what both sides added where User deleted the lines around it', () => {
  const others = 'type A = 1\ntype Claude = 1\ntype B = 1';
  const goalWith = (...fields: string[]) => ['interface Goal {', ...fields, '}'].join('\n');
  const fields = [goalWith('  id: string', '  text: string'), goalWith('  id: string', '  due: Date', '  text: string'), goalWith()] as const;

  expect(mergeUnlessClash(...fields)).toBeNull();
  expect(mergeTypedSource(...fields)).toBe(goalWith('  due: Date'));
  expect(mergeTypedSource('type A = 1\ntype B = 1', others, 'type User = 1')).toBe('type User = 1\ntype Claude = 1');
});

test('keeps both when they differ in nothing but an empty line of an empty sketch', () => {
  expect(mergeTypedSource('', '\ntype Claude = 1', 'type User = 1')).toBe('\ntype Claude = 1\n\ntype User = 1');
});

test('sees no clash in blank lines that only the order of two new models changes', () => {
  const base = 'type A = 1\ntype B = 1';

  expect(mergeUnlessClash(base, 'type A = 1\ntype Claude = 1\ntype B = 1', 'type A = 1\n\ntype User = 1\ntype B = 1')).toBe('type A = 1\ntype Claude = 1\n\ntype User = 1\ntype B = 1');
});

test('puts what others added first where both only add', () => {
  expect(mergeTypedSource('type A = 1', 'type A = 1\ntype Claude = 1', 'type A = 1\ntype User = 1')).toBe('type A = 1\ntype Claude = 1\ntype User = 1');
});

test('keeps a model whole that one side deleted and the other side changed', () => {
  const withDue = GOALS.replace('  text: string', '  text: string\n  due: Date');

  expect(mergeTypedSource(GOALS, withDue, 'type Unit = 1\ntype Skill = 1')).toBe(withDue);
  expect(mergeTypedSource('type A = 1\ntype B = 1', 'type B = 1', 'type A = 3\ntype B = 1')).toBe('type A = 3\ntype B = 1');
});

test('takes in nothing when both changed the same line', () => {
  expect(mergeTypedSource('type A = 1', 'type A = 2', 'type A = 3')).toBeNull();
});

test('the page keeps what User typed where both changed the same line', () => {
  expect(sourceOnPage('type A = 1', 'type A = 2', 'type A = 3')).toBe('type A = 3');
});
