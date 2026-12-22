import { expect, test } from 'bun:test';
import { type Idea, emptyBoard } from '../../shared/board.ts';
import { applyUndoParts } from './ApplyUndoParts.ts';

/** The images are used again when an attempt fails, so the board may not share anything with them. */

const idea = (id: string, fields: Partial<Idea> = {}): Idea => ({
  id, label: id, author: 'owner', place: 'board', pinned: false, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 1, ...fields,
});

test('brings back, takes off and restores only the named fields', () => {
  const board = { ...emptyBoard('Example topic'), ideas: [idea('added'), idea('changed', { pinned: true, reason: 'It pays' })] };
  const removed = idea('removed');
  applyUndoParts(board, [
    { kind: 'idea', id: 'added', change: 'takeOff', fields: [], before: null, after: idea('added') },
    { kind: 'idea', id: 'changed', change: 'restoreFields', fields: ['pinned'], before: idea('changed'), after: idea('changed', { pinned: true }) },
    { kind: 'idea', id: 'removed', change: 'putBack', fields: [], before: removed, after: null },
  ]);

  expect(board.ideas).toEqual([idea('changed', { reason: 'It pays' }), removed]);
  expect(board.ideas[1]).not.toBe(removed);
});

test('an idea comes back outside a cluster that is gone', () => {
  const board = emptyBoard('Example topic');
  applyUndoParts(board, [{ kind: 'idea', id: 'cost', change: 'putBack', fields: [], before: idea('cost', { clusterId: 'cluster-gone' }), after: null }]);

  expect(board.ideas[0]?.clusterId).toBeNull();
});
