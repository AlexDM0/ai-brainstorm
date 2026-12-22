import { afterEach, beforeEach, expect, test } from 'bun:test';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** Research and decisions name ideas by id, so a merge, and its undo, must reach them or they name an idea that is gone. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.claude(...['Other', 'Keep', 'Absorb'].map((label) => ({ type: 'addIdea', label }) as const));
  scratch.claude(
    { type: 'addResearch', question: 'What is usual?', ideas: ['Absorb', 'Other'] },
    { type: 'addResearch', question: 'What does it cost?', ideas: ['Absorb', 'Keep'] },
    { type: 'addResearch', question: 'Who reads it?', ideas: ['Other'] },
    { type: 'addDecision', title: 'Storage', sources: ['Keep', 'Other', 'Absorb'] },
  );
});

afterEach(() => scratch.remove());

const names = () => [...scratch.board.research.map(({ ideaIds }) => ideaIds), ...scratch.board.decisions.map(({ sourceIdeaIds }) => sourceIdeaIds)];
const NAMES_AT_THE_START = [['absorb', 'other'], ['absorb', 'keep'], ['other'], ['keep', 'other', 'absorb']];
const NAMES_AFTER_THE_MERGE = [['keep', 'other'], ['keep'], ['other'], ['keep', 'other']];

test('a merge names the kept idea one time each, and a reader hears of what changed', () => {
  scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });

  expect(names()).toEqual(NAMES_AFTER_THE_MERGE);
  expect(scratch.store.changesSince(2)).toMatchObject({ research: [{ id: 'R1' }, { id: 'R2' }], decisions: [{ id: 'D1' }] });
});

test('an undo of a merge gives every name back', () => {
  scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  scratch.store.undo();

  expect(names()).toEqual(NAMES_AT_THE_START);
  expect(scratch.store.changesSince(3)).toMatchObject({ research: [{ id: 'R1' }, { id: 'R2' }], decisions: [{ id: 'D1' }] });
});

test('two merges in a row lead to the last idea, and each undo takes one step back', () => {
  scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  scratch.owner({ type: 'merge', keep: 'Other', absorb: 'Keep' });
  expect(names()).toEqual([['other'], ['other'], ['other'], ['other']]);

  scratch.store.undo();
  expect(names()).toEqual(NAMES_AFTER_THE_MERGE);
  scratch.store.undo();
  expect(names()).toEqual(NAMES_AT_THE_START);
});

test('an undo leaves the kept idea named when it cannot bring the merged one back', () => {
  scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' }, { type: 'updateDecision', decision: 'D1', title: 'Format' });
  scratch.claude({ type: 'rename', idea: 'Keep', label: 'Absorb' });
  scratch.store.undo();

  expect(scratch.board.ideas.map(({ id }) => id)).toEqual(['other', 'keep']);
  expect(names()).toEqual(NAMES_AFTER_THE_MERGE);
});

test('an undo keeps the names that Claude gave since', () => {
  scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  scratch.claude({ type: 'attachResearch', research: 'R3', ideas: ['Keep'] }, { type: 'updateDecision', decision: 'D1', sources: ['Other'] });
  scratch.store.undo();

  expect(names()).toEqual([['absorb', 'other'], ['absorb', 'keep'], ['other', 'keep'], ['other']]);
});

test('a decision that comes back names the kept idea, and the merged one after the undo of the merge', () => {
  scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  scratch.owner({ type: 'removeDecision', decision: 'D1' });
  scratch.store.undo();
  expect(scratch.decision('D1').sourceIdeaIds).toEqual(['keep', 'other']);
  scratch.store.undo();
  expect(scratch.decision('D1').sourceIdeaIds).toEqual(['keep', 'other', 'absorb']);

  scratch.owner({ type: 'removeDecision', decision: 'D1' });
  scratch.claude({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  scratch.store.undo();
  expect(scratch.decision('D1').sourceIdeaIds).toEqual(['keep', 'other']);
});

test('an undo gives a decision the names it had, also when the action named the merged idea in it first', () => {
  scratch.claude({ type: 'updateDecision', decision: 'D1', sources: ['Keep'] });
  scratch.owner({ type: 'updateDecision', decision: 'D1', sources: ['Absorb', 'Other'] }, { type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  expect(scratch.decision('D1').sourceIdeaIds).toEqual(['keep', 'other']);
  scratch.store.undo();
  expect(scratch.decision('D1').sourceIdeaIds).toEqual(['keep']);

  scratch.claude({ type: 'updateDecision', decision: 'D1', sources: ['Absorb', 'Keep'] });
  scratch.owner({ type: 'updateDecision', decision: 'D1', sources: ['Absorb'] }, { type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  scratch.store.undo();
  expect(scratch.decision('D1').sourceIdeaIds).toEqual(['absorb', 'keep']);
});

test('two merges are undone one by one, also in a decision that changed along with the second', () => {
  scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  scratch.owner({ type: 'updateDecision', decision: 'D1', title: 'Format' }, { type: 'merge', keep: 'Other', absorb: 'Keep' });

  scratch.store.undo();
  expect(names()).toEqual(NAMES_AFTER_THE_MERGE);
  scratch.store.undo();
  expect(names()).toEqual(NAMES_AT_THE_START);
});

test('a merge the other way round after an undo ends at the idea that is there', () => {
  scratch.owner({ type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  scratch.store.undo();
  scratch.owner({ type: 'merge', keep: 'Absorb', absorb: 'Keep' });
  expect(names()).toEqual([['absorb', 'other'], ['absorb'], ['other'], ['absorb', 'other']]);
  scratch.owner({ type: 'removeIdea', idea: 'Absorb' });

  expect(scratch.board.ideas.map(({ id }) => id)).toEqual(['other']);
});

test('a merge follows into research of the same request, and past a restart', () => {
  scratch.claude({ type: 'addResearch', question: 'Is it new?', ideas: ['Absorb'] }, { type: 'merge', keep: 'Keep', absorb: 'Absorb' });
  expect(scratch.research('R4').ideaIds).toEqual(['keep']);
  scratch.reopen();
  scratch.claude({ type: 'merge', keep: 'Other', absorb: 'Keep' });

  expect(names()).toEqual([['other'], ['other'], ['other'], ['other'], ['other']]);
});
