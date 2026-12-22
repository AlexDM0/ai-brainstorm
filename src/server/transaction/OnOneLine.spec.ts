import { expect, test } from 'bun:test';
import { onOneLine } from './OnOneLine.ts';

/** A watcher prints one line for each request, and dictated text can hold any kind of line break. */

test('puts a space in the place of every line break and row of spaces', () => {
  expect(onOneLine(' A lesson\n\nhas\r\na\tbody\u2028and\u2029a\u0085title ')).toBe('A lesson has a body and a title');
});

test('leaves a text of one line as it is', () => {
  expect(onOneLine('A lesson has a body')).toBe('A lesson has a body');
});
