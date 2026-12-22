import { afterEach, beforeEach, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** What the session is about, in which phase it is, and how it ends. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

test('the topic can be changed, but not to nothing', () => {
  expect(scratch.claude({ type: 'setTopic', topic: ' Another topic ' })).toEqual(['set the topic to "Another topic"']);
  expect(scratch.board.topic).toBe('Another topic');
  expect(() => scratch.claude({ type: 'setTopic', topic: ' ' })).toThrow(new BoardActionError('"topic" must be a non-empty text'));
});

test('the session moves between its phases', () => {
  expect(scratch.owner({ type: 'setPhase', phase: 'decide' }, { type: 'setPhase', phase: 'plan' }, { type: 'setPhase', phase: 'explore' }))
    .toEqual(['moved the session to Decide', 'moved the session to Plan', 'moved the session to Explore']);
  expect(() => scratch.send([{ type: 'setPhase', phase: 'dream' }])).toThrow(new BoardActionError('Unknown phase "dream"'));
});

test('the Model phase opens only once the step has started', () => {
  expect(() => scratch.owner({ type: 'setPhase', phase: 'model' })).toThrow(new BoardActionError('The Model step has not started; send startModelling first'));
  scratch.owner({ type: 'startModelling' }, { type: 'setPhase', phase: 'explore' });

  expect(scratch.owner({ type: 'setPhase', phase: 'model' })).toEqual(['moved the session to Model']);
  expect(scratch.board.phase).toBe('model');
});

test('the session ends with the choice of User', () => {
  expect(scratch.owner({ type: 'endSession', choice: ' Build it ' })).toEqual(['ended the session: Build it']);
  expect(scratch.board.ending).toBe('Build it');
  expect(() => scratch.owner({ type: 'endSession', choice: '' })).toThrow(new BoardActionError('"choice" must be a non-empty text'));
});
