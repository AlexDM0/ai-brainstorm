import { expect, test } from 'bun:test';
import { BoardActionError } from '../../transaction/BoardActionError.ts';
import { readSince } from './SinceRequest.ts';

/** A revision that cannot be read must not pass for "nothing changed": the reader would miss what did. */

test('takes a whole number', () => {
  expect([readSince('0'), readSince('12'), readSince(String(Number.MAX_SAFE_INTEGER))]).toEqual([0, 12, Number.MAX_SAFE_INTEGER]);
});

test('refuses anything else', () => {
  for (const text of ['abc', '', ' ', '-1', '1.5', '1e3', '0x10', 'NaN', '99999999999999999999']) {
    expect(() => readSince(text)).toThrow(new BoardActionError('"since" must be a whole number from 0'));
  }
});
