import { expect, test } from 'bun:test';
import { type Board, type Idea, emptyBoard } from '../../shared/board.ts';
import type { EntityKey } from '../transaction/@types/EntityTypes.ts';
import type { EntityImages } from './@types/UndoTypes.ts';
import { progressOf, undoPartsOf } from './UndoParts.ts';

/** Each part stands or falls on its own, so what goes together decides how much an undo leaves. */

const idea: Idea = { id: 'cost', label: 'Cost', author: 'owner', place: 'board', pinned: false, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 1 };

const partsOf = (images: EntityImages) => undoPartsOf(new Map<EntityKey, EntityImages>([['idea:cost', images]]));
const boardWith = (...ideas: Idea[]): Board => ({ ...emptyBoard('Example topic'), ideas });

function progressOn(board: Board, images: EntityImages, removedSince: EntityKey[] = []) {
  return partsOf(images).map((part) => progressOf(part, board, new Set(removedSince)));
}

test('a new name goes together with the name before it, and other fields go alone', () => {
  const after = { ...idea, label: 'Price', previousLabel: 'Cost', pinned: true };

  expect(partsOf({ before: idea, after }).map(({ change, fields }) => ({ change, fields }))).toEqual([
    { change: 'restoreFields', fields: ['label', 'previousLabel'] },
    { change: 'restoreFields', fields: ['pinned'] },
  ]);
});

test('an entity that came or went is one part, and one that did both is none', () => {
  expect(partsOf({ before: idea, after: null })).toMatchObject([{ change: 'putBack' }]);
  expect(partsOf({ before: null, after: idea })).toMatchObject([{ change: 'takeOff' }]);
  expect(partsOf({ before: null, after: null })).toEqual([]);
});

test('a changed field is open until it gets another value', () => {
  const images = { before: idea, after: { ...idea, pinned: true } };

  expect(progressOn(boardWith({ ...idea, pinned: true, reason: 'It pays' }), images)).toEqual(['open']);
  expect(progressOn(boardWith(idea), images)).toEqual(['finished']);
  expect(progressOn(boardWith(), images)).toEqual(['changedSince']);
  const placed = { before: idea, after: { ...idea, place: 'parked' as const } };
  expect(progressOn(boardWith({ ...idea, place: 'outOfScope' }), placed)).toEqual(['changedSince']);
});

test('what was added is open until it changes, but its place in the row does not count', () => {
  const images = { before: null, after: { ...idea, rank: 1 } };

  expect(progressOn(boardWith({ ...idea, rank: 4 }), images)).toEqual(['open']);
  expect(progressOn(boardWith({ ...idea, reason: 'It pays' }), images)).toEqual(['changedSince']);
  expect(progressOn(boardWith(), images)).toEqual(['finished']);
});

test('what Claude removed since is not touched, also when it is there again', () => {
  expect(progressOn(boardWith(), { before: idea, after: null }, ['idea:cost'])).toEqual(['changedSince']);
  expect(progressOn(boardWith(idea), { before: null, after: idea }, ['idea:cost'])).toEqual(['changedSince']);
  expect(progressOn(boardWith(), { before: idea, after: null })).toEqual(['open']);
});
