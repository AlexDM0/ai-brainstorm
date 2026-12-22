import { afterEach, beforeEach, expect, test } from 'bun:test';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import { ScratchBoard } from '../testing/ScratchBoard.ts';

/** Two ideas hold at most one link, whatever its direction, so a second one replaces the first. */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
  scratch.claude({ type: 'addIdea', label: 'Outcomes' }, { type: 'addIdea', label: 'Baseline' });
});

afterEach(() => scratch.remove());

test('a link builds on, pulls against or is an alternative', () => {
  expect(scratch.claude({ type: 'link', from: 'Baseline', to: 'Outcomes' })).toEqual(['linked "Baseline" builds on "Outcomes"']);
  expect(scratch.board.links).toEqual([{ id: 'baseline--builds-on--outcomes', kind: 'buildsOn', from: 'baseline', to: 'outcomes', revision: 2 }]);
  expect(scratch.claude({ type: 'link', from: 'Outcomes', to: 'Baseline', kind: 'pullsAgainst' })).toEqual(['linked "Outcomes" pulls against "Baseline"']);
  expect(scratch.claude({ type: 'link', from: 'Outcomes', to: 'Baseline', kind: 'alternativeTo' })).toEqual(['linked "Outcomes" is an alternative to "Baseline"']);
  expect(scratch.links()).toEqual(['outcomes--alternative-to--baseline']);
});

test('a second link in the other direction replaces the first, and its undo brings the first back', () => {
  scratch.claude({ type: 'link', from: 'Baseline', to: 'Outcomes' });
  scratch.owner({ type: 'link', from: 'Outcomes', to: 'Baseline' });
  expect(scratch.links()).toEqual(['outcomes--builds-on--baseline']);
  scratch.store.undo();

  expect(scratch.links()).toEqual(['baseline--builds-on--outcomes']);
});

test('the same link again stays one link, with a new revision', () => {
  scratch.claude({ type: 'link', from: 'Baseline', to: 'Outcomes' });
  scratch.claude({ type: 'link', from: 'Baseline', to: 'Outcomes' });

  expect(scratch.board.links).toMatchObject([{ id: 'baseline--builds-on--outcomes', revision: 3 }]);
  expect(scratch.board.removals).toEqual([]);
});

test('a link is refused for an unknown kind, an unknown idea and an idea and itself', () => {
  expect(() => scratch.send([{ type: 'link', from: 'Baseline', to: 'Outcomes', kind: 'likes' }])).toThrow(new BoardActionError('Unknown link kind "likes"'));
  expect(() => scratch.claude({ type: 'link', from: 'Baseline', to: 'Missing' })).toThrow(new BoardActionError('No idea matches "Missing"'));
  expect(() => scratch.claude({ type: 'link', from: 'Baseline', to: 'baseline' })).toThrow(new BoardActionError('"Baseline" cannot link to itself'));
});

test('unlinking works from either side, and is refused where there is no link', () => {
  scratch.claude({ type: 'link', from: 'Baseline', to: 'Outcomes' });

  expect(scratch.owner({ type: 'unlink', from: 'Outcomes', to: 'Baseline' })).toEqual(['unlinked "Outcomes" and "Baseline"']);
  expect(scratch.board).toMatchObject({ links: [], removals: [{ kind: 'link', id: 'baseline--builds-on--outcomes', revision: 3 }] });
  expect(() => scratch.owner({ type: 'unlink', from: 'Outcomes', to: 'Baseline' })).toThrow(new BoardActionError('"Outcomes" and "Baseline" are not linked'));
});
