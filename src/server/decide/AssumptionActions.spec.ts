import { afterEach, beforeEach, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** The working assumptions are one point that settles itself once User has handled each of them. Claude can move or replace them just before an action of User arrives, and that action may then touch no other assumption than the one User saw. */

const ONE_USER = { index: 0, text: 'One user' };
const ONE_MACHINE = { index: 1, text: 'One machine' };
const NO_LOGIN = { index: 2, text: 'No login' };

const refusalOfChanged = new BoardActionError('The working assumptions changed in the meantime; look at the list again');

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.claude({ type: 'proposeDecisions', decisions: [{ kind: 'assumptions', assumptions: [{ text: 'One user' }, { text: 'One machine' }, { text: 'No login' }] }] });
});

afterEach(() => scratch.remove());

test('the group settles once each assumption is confirmed or pulled out', () => {
  expect(scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_USER, NO_LOGIN] })).toEqual(['confirmed the working assumptions: "One user", "No login"']);
  expect(scratch.decision('A')).toMatchObject({ state: 'open', outcome: null, assumptions: [{ confirmed: true }, { confirmed: false }, { confirmed: true }] });
  expect(scratch.owner({ type: 'pullOutAssumption', ...ONE_MACHINE })).toEqual(['pulled out the assumption "One machine" to decide on its own']);
  expect(scratch.decision('A')).toMatchObject({ state: 'decided', outcome: '2 confirmed, 1 pulled out to decide on their own', assumptions: [{}, { pulledOut: true }, {}] });
});

test('the outcome names only the confirmed ones when none was pulled out', () => {
  scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_USER, ONE_MACHINE, NO_LOGIN] });
  expect(scratch.decision('A').outcome).toBe('3 confirmed');
  scratch.store.undo();
  expect(scratch.decision('A')).toMatchObject({ state: 'open', outcome: null });
});

test('an assumption that is pulled out is not confirmed too', () => {
  scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_USER] }, { type: 'pullOutAssumption', ...ONE_USER });
  expect(scratch.decision('A').assumptions[0]).toMatchObject({ confirmed: false, pulledOut: true });

  expect(() => scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_USER, ONE_MACHINE] })).toThrow(new BoardActionError('The assumption "One user" was pulled out to decide on its own; reopen A to confirm it here'));
  scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_MACHINE, NO_LOGIN] });
  expect(scratch.decision('A').outcome).toBe('2 confirmed, 1 pulled out to decide on their own');
});

test('reopening the group makes each assumption open to confirm again', () => {
  scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_USER, ONE_MACHINE] }, { type: 'pullOutAssumption', ...NO_LOGIN });
  scratch.owner({ type: 'reopenDecision', decision: 'A' });

  expect(scratch.decision('A')).toMatchObject({ state: 'open', outcome: null });
  expect(scratch.decision('A').assumptions.some(({ confirmed, pulledOut }) => confirmed || pulledOut)).toBe(false);
  scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_USER, ONE_MACHINE, NO_LOGIN] });
  expect(scratch.decision('A')).toMatchObject({ state: 'decided', outcome: '3 confirmed' });
});

test('an assumption that Claude moved, replaced or took out first is refused, and nothing changes', () => {
  const listsFromClaude = [
    ['One machine', 'One user', 'No login'],
    ['Two users', 'Two machines', 'No login'],
    [],
  ];

  for (const texts of listsFromClaude) {
    scratch.claude({ type: 'updateDecision', decision: 'A', assumptions: texts.map((text) => ({ text })) });
    const before = structuredClone(scratch.board);

    expect(() => scratch.owner({ type: 'confirmAssumptions', assumptions: [NO_LOGIN, ONE_USER] })).toThrow(refusalOfChanged);
    expect(() => scratch.owner({ type: 'pullOutAssumption', ...ONE_MACHINE })).toThrow(refusalOfChanged);
    expect(scratch.board).toEqual(before);
  }
});

test('a position without the text, or no assumption at all, is refused', () => {
  const refusal = new BoardActionError('Name each working assumption by its position, "index", and its "text"');
  const before = structuredClone(scratch.board);

  expect(() => scratch.send([{ type: 'confirmAssumptions', indices: [0] }], 'owner')).toThrow(refusal);
  expect(() => scratch.send([{ type: 'confirmAssumptions', assumptions: [] }], 'owner')).toThrow(refusal);
  expect(() => scratch.send([{ type: 'confirmAssumptions', assumptions: [{ index: 0 }] }], 'owner')).toThrow(refusal);
  expect(() => scratch.send([{ type: 'pullOutAssumption', index: 0 }], 'owner')).toThrow(refusal);
  expect(() => scratch.send([{ type: 'pullOutAssumption', text: 'One user' }], 'owner')).toThrow(refusal);
  expect(scratch.board).toEqual(before);
});

test('a group that does not exist is refused', () => {
  scratch.claude({ type: 'removeDecision', decision: 'A' });
  expect(() => scratch.owner({ type: 'confirmAssumptions', assumptions: [ONE_USER] })).toThrow(new BoardActionError('No decision A'));
});
