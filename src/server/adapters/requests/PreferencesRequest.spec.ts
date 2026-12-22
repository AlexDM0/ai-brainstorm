import { expect, test } from 'bun:test';
import { BoardActionError } from '../../transaction/BoardActionError.ts';
import { readPreferencesRequest } from './PreferencesRequest.ts';

/** The page sends one preference at a time, and leaves out what it does not change. */

test('takes an object, whatever it holds', () => {
  expect(readPreferencesRequest({ theme: 'dark' })).toEqual({ theme: 'dark' });
  expect(readPreferencesRequest({})).toEqual({});
});

test('refuses anything else', () => {
  for (const body of [null, 5, 'dark', true, ['dark']]) expect(() => readPreferencesRequest(body)).toThrow(new BoardActionError('The body must be an object with preferences'));
});
