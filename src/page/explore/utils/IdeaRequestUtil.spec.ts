import { describe, expect, test } from 'bun:test';
import { exampleCluster, exampleIdea } from '../testing/ExampleBoard.ts';
import { IdeaRequestUtil } from './IdeaRequestUtil.ts';

/** User reads the message and undoes by it, so it must tell the same as the action does. */

const cost = exampleIdea('cost', { label: 'Token cost' });

describe('IdeaRequestUtil', () => {
  test('words a move by where the idea goes', () => {
    expect(IdeaRequestUtil.move(cost, 'parked')).toEqual({ actions: [{ type: 'move', idea: 'cost', to: 'parked' }], message: 'Token cost is parked' });
    expect(IdeaRequestUtil.move(cost, 'outOfScope').message).toBe('Token cost is out of scope');
  });

  test('tells a possibility pulled in from an idea restored', () => {
    expect(IdeaRequestUtil.pullIn(cost).actions).toEqual(IdeaRequestUtil.restore(cost).actions);
    expect([IdeaRequestUtil.pullIn(cost).message, IdeaRequestUtil.restore(cost).message]).toEqual(['Token cost is pulled in', 'Token cost is back on the board']);
  });

  test('pins what is not pinned, and the other way round', () => {
    expect(IdeaRequestUtil.togglePin(cost)).toEqual({ actions: [{ type: 'pin', idea: 'cost', pinned: true }], message: 'Token cost is pinned as central' });
    expect(IdeaRequestUtil.togglePin({ ...cost, pinned: true })).toEqual({ actions: [{ type: 'pin', idea: 'cost', pinned: false }], message: 'Token cost is no longer pinned' });
  });

  test('merges the second into the first', () => {
    expect(IdeaRequestUtil.merge(cost, exampleIdea('spend'))).toEqual({ actions: [{ type: 'merge', keep: 'cost', absorb: 'spend' }], message: 'spend merged into Token cost' });
  });

  test('says nothing about folding and ranking, which show for themselves', () => {
    expect(IdeaRequestUtil.fold(exampleCluster('money', false), true)).toEqual({ actions: [{ type: 'foldCluster', cluster: 'money', folded: true }] });
    expect(IdeaRequestUtil.rankPossibilities(['cost']).message).toBeUndefined();
  });

  test('asks nothing for a cluster that is that way already, which would leave an undo step without a change', () => {
    expect(IdeaRequestUtil.fold(exampleCluster('money', false), false)).toBeNull();
    expect(IdeaRequestUtil.fold(exampleCluster('money', true), true)).toBeNull();
  });
});
