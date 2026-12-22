import { expect, test } from 'bun:test';
import { UndoHistory } from './UndoHistory.ts';

/** A message on the page names its action by the revision, so each step must be known by the one it was answered with. */

const step = (revision: number) => ({ revision, summary: `Change ${revision}`, images: new Map(), sketches: { images: new Map(), codeNamesBefore: new Map(), codeNamesAfter: new Map() }, deciding: null });

test('knows a step by its revision until it is taken off', () => {
  const history = new UndoHistory();
  history.add(step(3));
  history.add(step(5));

  expect([history.has(3), history.has(4), history.has(5), history.last()?.revision]).toEqual([true, false, true, 5]);
  history.removeLast();
  expect([history.has(5), history.last()?.revision]).toEqual([false, 3]);
});

test('typing that goes on takes the revision of the last edit', () => {
  const history = new UndoHistory();
  history.add(step(3));
  history.extendLast({ id: 'sketch-1', name: 'Sketch 1', codeName: 'Sketch1', source: 'a', changes: [], revision: 4, acceptedEditIds: [] }, 4);

  expect([history.has(3), history.has(4)]).toEqual([false, true]);
});

test('what Claude removes is remembered for the steps before it only', () => {
  const history = new UndoHistory();
  history.add(step(1));
  history.rememberRemoved(['idea:cost']);
  history.add(step(3));

  expect(history.last()?.removedSince).toEqual(new Set());
  history.removeLast();
  expect(history.last()?.removedSince).toEqual(new Set(['idea:cost']));
});
