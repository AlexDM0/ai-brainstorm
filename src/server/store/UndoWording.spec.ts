import { expect, test } from 'bun:test';
import { undoSentence } from './UndoWording.ts';

/** Claude reads these sentences in the history, and User reads them when nothing was undone. */

const action = { summary: 'pinned "Cost"', undone: true, stays: [], decidingWentOn: false };

test('an undo that is complete names the action alone', () => {
  expect(undoSentence(action)).toBe('undid: pinned "Cost"');
});

test('an undo in part adds a note for each reason, with the names together', () => {
  expect(undoSentence({
    ...action,
    stays:          [{ name: 'Cost', reason: 'changedSince' }, { name: 'Baseline', reason: 'nameIsTaken' }, { name: 'D1', reason: 'changedSince' }, { name: 'Scope', reason: 'rowIsFull' }],
    decidingWentOn: true,
  })).toBe([
    'undid: pinned "Cost"',
    'kept what changed since in "Cost", "D1"',
    'did not bring back "Baseline", because another has that name now',
    'did not bring "Scope" back to the possibilities, because that row is full',
    'kept the decisions, because deciding went on since',
  ].join('; '));
});

test('an undo that did nothing gives the reasons', () => {
  expect(undoSentence({ ...action, undone: false, stays: [{ name: 'Cost', reason: 'changedSince' }, { name: 'Baseline', reason: 'nameIsTaken' }, { name: 'Scope', reason: 'rowIsFull' }] }))
    .toBe('could not undo, because "Cost" changed since and another has the name "Baseline" now and the possibilities row has no room for "Scope": pinned "Cost"');
});
