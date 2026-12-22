import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** Claude proposes a cut or objects to one; only User takes an idea out. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

describe('cutting an idea', () => {
  beforeEach(() => void scratch.claude({ type: 'addIdea', label: 'Outcomes' }, { type: 'pin', idea: 'Outcomes', pinned: true }));

  test('Claude proposes, and User accepts', () => {
    expect(scratch.claude({ type: 'proposeCut', idea: 'Outcomes', reason: ' Too much ' })).toEqual(['proposed cutting "Outcomes": Too much']);
    expect(scratch.idea('outcomes').proposedCutReason).toBe('Too much');
    expect(scratch.owner({ type: 'answerProposedCut', idea: 'Outcomes', accept: true })).toEqual(['accepted the proposed cut: "Outcomes" is out of scope']);
    expect(scratch.idea('outcomes')).toMatchObject({ place: 'outOfScope', pinned: false, proposedCutReason: null });
  });

  test('Claude proposes, and User refuses', () => {
    scratch.claude({ type: 'proposeCut', idea: 'Outcomes', reason: 'Too much' });

    expect(scratch.owner({ type: 'answerProposedCut', idea: 'Outcomes', accept: false })).toEqual(['refused the proposed cut: "Outcomes" stays']);
    expect(scratch.idea('outcomes')).toMatchObject({ place: 'board', pinned: true, proposedCutReason: null });
  });

  test('is refused without a reason, and an answer without a proposal', () => {
    expect(() => scratch.claude({ type: 'proposeCut', idea: 'Outcomes', reason: '' })).toThrow(new BoardActionError('"reason" must be a non-empty text'));
    expect(() => scratch.owner({ type: 'answerProposedCut', idea: 'Outcomes', accept: true })).toThrow(new BoardActionError('No cut is proposed for "Outcomes"'));
  });

  test('Claude objects to a cut, and drops the objection', () => {
    expect(scratch.claude({ type: 'setCutObjection', idea: 'Outcomes', reason: ' Others need it ' })).toEqual(['objects to cutting "Outcomes": Others need it']);
    expect(scratch.idea('outcomes').cutObjection).toBe('Others need it');
    expect(scratch.claude({ type: 'setCutObjection', idea: 'Outcomes', reason: null })).toEqual(['dropped the objection on "Outcomes"']);
    expect(scratch.idea('outcomes').cutObjection).toBeNull();
  });
});
