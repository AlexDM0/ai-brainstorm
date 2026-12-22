import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** Where an idea goes, and the possibilities row, which has room for ten and an order. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

describe('the possibilities row', () => {
  const fillTheRow = () => scratch.claude(...Array.from({ length: 10 }, (_, index) => ({ type: 'addIdea', label: `Possibility ${index + 1}`, place: 'arrived' }) as const));

  test('takes no eleventh idea, neither a new one nor one from elsewhere', () => {
    fillTheRow();
    scratch.claude({ type: 'addIdea', label: 'Outcomes' });
    const refusal = new BoardActionError('The possibilities row holds 10: pull one in or drop one before adding another');

    expect(() => scratch.claude({ type: 'addIdea', label: 'Eleventh', place: 'arrived' })).toThrow(refusal);
    expect(() => scratch.owner({ type: 'move', idea: 'Outcomes', to: 'arrived' })).toThrow(refusal);
    scratch.owner({ type: 'move', idea: 'Possibility 1', to: 'arrived' });
    expect(scratch.idea('possibility-1').rank).toBe(1);
  });

  test('is ordered as asked, and takes a next idea after the highest rank', () => {
    scratch.claude({ type: 'addIdea', label: 'First', place: 'arrived' }, { type: 'addIdea', label: 'Second', place: 'arrived' }, { type: 'addIdea', label: 'Third' });

    expect(scratch.claude({ type: 'rankPossibilities', ideas: ['second', 'First'] })).toEqual(['ranked the possibilities: "Second", "First"']);
    expect(scratch.board.ideas.map((idea) => idea.rank)).toEqual([2, 1, undefined]);
    scratch.owner({ type: 'move', idea: 'First', to: 'board' }, { type: 'move', idea: 'Third', to: 'arrived' });
    expect(scratch.idea('third').rank).toBe(2);
    expect(() => scratch.claude({ type: 'rankPossibilities', ideas: ['Missing'] })).toThrow(new BoardActionError('No idea matches "Missing"'));
    expect(scratch.send([{ type: 'rankPossibilities' }]).summaries).toEqual(['ranked the possibilities: ']);
  });

  test('puts the ideas that are named first and leaves the others after them in their order', () => {
    scratch.claude(...['One', 'Two', 'Three', 'Four'].map((label) => ({ type: 'addIdea', label, place: 'possible' }) as const));
    const row = () => [...scratch.board.ideas].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)).map(({ id, rank }) => [id, rank]);

    expect(scratch.owner({ type: 'rankPossibilities', ideas: ['Four', 'Two', 'four'] })).toEqual(['ranked the possibilities: "Four", "Two"']);
    expect(row()).toEqual([['four', 1], ['two', 2], ['one', 3], ['three', 4]]);
    scratch.store.undo();
    expect(row()).toEqual([['one', 1], ['two', 2], ['three', 3], ['four', 4]]);
  });

  test('refuses an order that names an idea outside it, and stays as it is', () => {
    scratch.claude({ type: 'addIdea', label: 'First', place: 'possible' }, { type: 'addIdea', label: 'Second', place: 'possible' }, { type: 'addIdea', label: 'Outcomes' });

    expect(() => scratch.claude({ type: 'rankPossibilities', ideas: ['Second', 'Outcomes'] })).toThrow(new BoardActionError('"Outcomes" is not in the possibilities row'));
    expect(scratch.board.ideas.map((idea) => idea.rank)).toEqual([1, 2, undefined]);
  });
});

describe('moving an idea', () => {
  test('says where it went and where it came from', () => {
    scratch.claude({ type: 'addIdea', label: 'Outcomes', place: 'arrived' });
    const moves = (['board', 'outOfScope', 'board', 'parked', 'arrived', 'parked', 'board', 'board'] as const).flatMap((to) => scratch.owner({ type: 'move', idea: 'Outcomes', to }));

    expect(moves).toEqual([
      'pulled "Outcomes" into the board',
      'moved "Outcomes" to out of scope',
      'restored "Outcomes" to the board from out of scope',
      'moved "Outcomes" to parked',
      'moved "Outcomes" to possibilities',
      'moved "Outcomes" to parked',
      'restored "Outcomes" to the board from parked',
      'restored "Outcomes" to the board from on the board',
    ]);
  });

  test('off the board unpins it and drops the proposed cut, and keeps its links', () => {
    scratch.claude({ type: 'addIdea', label: 'Outcomes' }, { type: 'addIdea', label: 'Reuse rate', buildsOn: ['Outcomes'] });
    scratch.claude({ type: 'pin', idea: 'Outcomes', pinned: true }, { type: 'proposeCut', idea: 'Outcomes', reason: 'Too much' });
    scratch.owner({ type: 'move', idea: 'Outcomes', to: 'board' });
    expect(scratch.idea('outcomes')).toMatchObject({ pinned: true, proposedCutReason: 'Too much' });
    scratch.owner({ type: 'move', idea: 'Outcomes', to: 'parked' });

    expect(scratch.idea('outcomes')).toMatchObject({ place: 'parked', pinned: false, proposedCutReason: null });
    expect(scratch.links()).toEqual(['reuse-rate--builds-on--outcomes']);
  });

  test('is refused for an unknown place, before the idea is looked for, and for an unknown idea', () => {
    expect(() => scratch.send([{ type: 'move', idea: 'Missing', to: 'settled' }])).toThrow(new BoardActionError('Unknown place "settled"'));
    expect(() => scratch.owner({ type: 'move', idea: 'Missing', to: 'parked' })).toThrow(new BoardActionError('No idea matches "Missing"'));
    expect(() => scratch.send([{ type: 'move', to: 'parked' }])).toThrow(new BoardActionError('No idea matches "undefined"'));
  });
});
