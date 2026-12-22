import { expect, test } from 'bun:test';
import { type Idea, emptyBoard } from '../../shared/board.ts';
import { BoardActionError } from './BoardActionError.ts';
import { BoardTransaction } from './BoardTransaction.ts';

/** A reader takes off what the removals list, so an entity that is on the board may never be among them. */

const cost: Idea = { id: 'cost', label: 'Cost', author: 'owner', place: 'board', pinned: false, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 1 };

test('lists what is gone, and takes it off that list when it is there again', () => {
  const removal = new BoardTransaction({ ...emptyBoard('Example topic'), revision: 1, ideas: [cost] }, 'owner');
  removal.touch('idea', 'cost');
  removal.board.ideas = [];
  const without = removal.commit([]);
  expect(without.removals).toEqual([{ kind: 'idea', id: 'cost', revision: 2 }]);

  const others = [{ kind: 'link', id: 'cost', revision: 2 } as const, { kind: 'idea', id: 'scope', revision: 2 } as const];
  const comeback = new BoardTransaction({ ...without, removals: [...without.removals, ...others] }, 'owner');
  comeback.touch('idea', 'cost');
  comeback.board.ideas.push(structuredClone(cost));

  expect(comeback.commit([])).toMatchObject({ removals: others, ideas: [{ id: 'cost', revision: 3 }] });
});

test('keeps every request to Claude on one line', () => {
  const transaction = new BoardTransaction(emptyBoard('Example topic'), 'owner');
  transaction.addRequest('answered D1: "A file\r\nfor now"');

  expect(transaction.requests).toEqual(['answered D1: "A file for now"']);
  expect(transaction.commit([]).history).toEqual([{ revision: 1, actor: 'owner', summary: 'answered D1: "A file for now"', kind: 'request' }]);
});

test('finds a decision without touching it', () => {
  const transaction = new BoardTransaction(emptyBoard('Example topic'), 'owner');

  expect(() => transaction.decision('D1')).toThrow(new BoardActionError('No decision D1'));
  expect(transaction.beforeImages.size).toBe(0);
});
