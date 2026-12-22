import { expect, test } from 'bun:test';
import { BoardActionError } from '../../transaction/BoardActionError.ts';
import { readUndoRequest } from './UndoRequest.ts';

/** A revision that cannot be read must not pass for "the last change": that can undo something else than was asked. */

test('takes the revision, and none for the last change', () => {
  expect(['{"revision":12}', '{}', '', ' '].map(readUndoRequest)).toEqual([12, undefined, undefined, undefined]);
});

test('refuses a revision that is no whole number', () => {
  for (const revision of ['null', '"12"', '1.5', '-1', '[]']) {
    expect(() => readUndoRequest(`{"revision":${revision}}`)).toThrow(new BoardActionError('"revision" must be a whole number from 0'));
  }
});

test('refuses a body that is no object', () => {
  for (const body of ['12', 'null', '[12]', '"12"']) expect(() => readUndoRequest(body)).toThrow(BoardActionError);
  expect(() => readUndoRequest('{')).toThrow(SyntaxError);
});
