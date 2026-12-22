import { afterEach, beforeEach, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** The working assumptions are one point that settles itself once User has handled each of them. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.claude({ type: 'proposeDecisions', decisions: [{ kind: 'assumptions', assumptions: [{ text: 'One user' }, { text: 'One machine' }, { text: 'No login' }] }] });
});

afterEach(() => scratch.remove());

test('the group settles once each assumption is confirmed or pulled out', () => {
  expect(scratch.owner({ type: 'confirmAssumptions', indices: [0, 2] })).toEqual(['confirmed the working assumptions: "One user", "No login"']);
  expect(scratch.decision('A')).toMatchObject({ state: 'open', outcome: null, assumptions: [{ confirmed: true }, { confirmed: false }, { confirmed: true }] });
  expect(scratch.owner({ type: 'pullOutAssumption', index: 1 })).toEqual(['pulled out the assumption "One machine" to decide on its own']);
  expect(scratch.decision('A')).toMatchObject({ state: 'decided', outcome: '2 confirmed, 1 pulled out to decide on their own', assumptions: [{}, { pulledOut: true }, {}] });
});

test('the outcome names only the confirmed ones when none was pulled out', () => {
  scratch.owner({ type: 'confirmAssumptions', indices: [0, 1, 2] });
  expect(scratch.decision('A').outcome).toBe('3 confirmed');
  scratch.store.undo();
  expect(scratch.decision('A')).toMatchObject({ state: 'open', outcome: null });
});

test('an assumption or a group that does not exist is refused', () => {
  expect(() => scratch.owner({ type: 'confirmAssumptions', indices: [3] })).toThrow(new BoardActionError('There is no working assumption 3'));
  expect(() => scratch.owner({ type: 'pullOutAssumption', index: -1 })).toThrow(new BoardActionError('There is no working assumption -1'));
  scratch.claude({ type: 'removeDecision', decision: 'A' });
  expect(() => scratch.owner({ type: 'confirmAssumptions', indices: [0] })).toThrow(new BoardActionError('No decision A'));
});
