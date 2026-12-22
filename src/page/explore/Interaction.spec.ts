import { describe, expect, test } from 'bun:test';
import { interactionOn, pendingCutOf, selectionAfterClick, untouchedInteraction } from './Interaction.ts';
import { exampleBoard, exampleIdea, exampleLink } from './testing/ExampleBoard.ts';

/** Keys act on what is hovered or selected, so nothing may stay so that a new board no longer has in that place. */

describe('selectionAfterClick', () => {
  test('selects one, and lets go of it on the second click', () => {
    expect(selectionAfterClick(['time'], 'cost', false)).toEqual(['cost']);
    expect(selectionAfterClick(['cost'], 'cost', false)).toEqual([]);
  });

  test('leaves one of two when that one is clicked', () => {
    expect(selectionAfterClick(['time', 'cost'], 'cost', false)).toEqual(['cost']);
  });

  test('adds up to two and then lets go of the oldest', () => {
    expect(selectionAfterClick(['time'], 'cost', true)).toEqual(['time', 'cost']);
    expect(selectionAfterClick(['time', 'cost'], 'reuse', true)).toEqual(['cost', 'reuse']);
    expect(selectionAfterClick(['time', 'cost'], 'time', true)).toEqual(['cost']);
  });
});

describe('pendingCutOf', () => {
  const base = exampleIdea('base');

  test('counts only ideas on the board that build on it', () => {
    const board = exampleBoard({
      ideas: [base, exampleIdea('dependent'), exampleIdea('parked', { place: 'parked' }), exampleIdea('rival')],
      links: [exampleLink('dependent', 'buildsOn', 'base'), exampleLink('parked', 'buildsOn', 'base'), exampleLink('rival', 'pullsAgainst', 'base'), exampleLink('base', 'buildsOn', 'rival')],
    });

    expect(pendingCutOf(base, 'parked', board)).toEqual({ ideaId: 'base', to: 'parked', dependentIds: ['dependent'] });
  });

  test('asks nothing when no idea builds on it', () => {
    expect(pendingCutOf(base, 'parked', exampleBoard({ ideas: [base] }))).toBeNull();
  });
});

describe('interactionOn', () => {
  const pointingAtAll = { hoveredNodeId: 'cost', hoveredArrivalId: 'soon', hoveredRowId: 'held', selectedNodeIds: ['cost', 'time'], pendingCut: { ideaId: 'cost', to: 'parked', dependentIds: [] }, isRenaming: true } as const;
  const touched = { ...pointingAtAll, selectedNodeIds: [...pointingAtAll.selectedNodeIds], pendingCut: { ...pointingAtAll.pendingCut, dependentIds: [] } };
  const ideas = [exampleIdea('cost'), exampleIdea('time'), exampleIdea('soon', { place: 'arrived' }), exampleIdea('held', { place: 'parked' })];

  test('keeps what is still in its place', () => {
    expect(interactionOn(exampleBoard({ ideas }), touched, ({ id }) => id)).toEqual(touched);
  });

  test('lets go of what moved elsewhere', () => {
    const swapped = [exampleIdea('cost', { place: 'parked' }), exampleIdea('time'), exampleIdea('soon'), exampleIdea('held', { place: 'arrived' })];
    const placed = interactionOn(exampleBoard({ ideas: swapped }), touched, (idea) => (idea.place === 'board' ? idea.id : null));

    expect(placed).toEqual({ ...untouchedInteraction(), selectedNodeIds: ['time'], isRenaming: true });
  });

  test('lets go of a balloon that went into a folded cluster, and keeps the cluster itself', () => {
    const board = exampleBoard({ ideas });

    expect(interactionOn(board, touched, () => 'cluster:cost').hoveredNodeId).toBeNull();
    expect(interactionOn(board, { ...touched, hoveredNodeId: 'cluster:cost' }, () => 'cluster:cost').hoveredNodeId).toBe('cluster:cost');
  });
});
