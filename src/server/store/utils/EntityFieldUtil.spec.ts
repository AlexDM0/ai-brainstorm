import { expect, test } from 'bun:test';
import type { Idea } from '../../../shared/board.ts';
import { EntityFieldUtil } from './EntityFieldUtil.ts';

/** Optional fields come and go, so "absent" and "null" must not read as a change that Claude made. */

const idea: Idea = { id: 'cost', label: 'Cost', author: 'owner', place: 'board', pinned: false, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 1 };

test('names the fields that differ, but not the revision', () => {
  expect(EntityFieldUtil.changedFields(idea, { ...idea, pinned: true, reason: 'It pays', revision: 2 })).toEqual(['pinned', 'reason']);
  expect(EntityFieldUtil.changedFields({ ...idea, reason: 'It pays' }, idea)).toEqual(['reason']);
});

test('an absent field is the same as an empty one', () => {
  expect(EntityFieldUtil.changedFields(idea, { ...idea, rank: undefined })).toEqual([]);
  expect(EntityFieldUtil.isSameValue(idea, { ...idea, clusterId: 'cluster-group' }, 'clusterId')).toBe(false);
});

test('copies one field, and takes away one that is not there', () => {
  const target: Idea = { ...idea, label: 'Price', pinned: true, reason: 'It pays' };
  EntityFieldUtil.copyField(idea, target, 'label');
  EntityFieldUtil.copyField(idea, target, 'reason');

  expect(target).toEqual({ ...idea, pinned: true });
  expect(Object.keys(target)).toEqual(Object.keys(idea));
});
