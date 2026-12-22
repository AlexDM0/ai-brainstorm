import { describe, expect, test } from 'bun:test';
import { interactionOn, pendingCutOf, selectionAfterClick, untouchedInteraction } from './Interaction.ts';
import { exampleBoard, exampleIdea, exampleLink, exampleResearch } from './testing/ExampleBoard.ts';

/** Keys act on what is hovered or selected, so nothing may stay so that a new board no longer has in that place. */

describe('selectionAfterClick', () => {
  const click = { isAdding: false, showsDetail: false };
  const shiftClick = { ...click, isAdding: true };

  test('selects one, and lets go of it on the second click', () => {
    expect(selectionAfterClick(['time'], 'cost', click)).toEqual(['cost']);
    expect(selectionAfterClick(['cost'], 'cost', { ...click, showsDetail: true })).toEqual([]);
  });

  test('keeps the selected one when its details were closed, so that they open again', () => {
    expect(selectionAfterClick(['cost'], 'cost', click)).toEqual(['cost']);
  });

  test('leaves one of two when that one is clicked', () => {
    expect(selectionAfterClick(['time', 'cost'], 'cost', { ...click, showsDetail: true })).toEqual(['cost']);
  });

  test('adds up to two and then lets go of the oldest', () => {
    expect(selectionAfterClick(['time'], 'cost', shiftClick)).toEqual(['time', 'cost']);
    expect(selectionAfterClick(['time', 'cost'], 'reuse', shiftClick)).toEqual(['cost', 'reuse']);
    expect(selectionAfterClick(['time', 'cost'], 'time', shiftClick)).toEqual(['cost']);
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

  test('asks about a cut with the ideas that build on it now', () => {
    const asking = { ...untouchedInteraction(), pendingCut: { ideaId: 'cost', to: 'parked' as const, dependentIds: ['time'] } };
    const dependentsWith = (links: ReturnType<typeof exampleLink>[]) => interactionOn(exampleBoard({ ideas: [...ideas, exampleIdea('reuse')], links }), asking, ({ id }) => id).pendingCut?.dependentIds;

    expect(dependentsWith([exampleLink('time', 'buildsOn', 'cost'), exampleLink('reuse', 'buildsOn', 'cost')])).toEqual(['time', 'reuse']);
    expect(dependentsWith([])).toEqual([]);
  });

  test('lets go of a balloon that went into a folded cluster, and keeps the cluster itself', () => {
    const board = exampleBoard({ ideas });

    expect(interactionOn(board, touched, () => 'cluster:cost').hoveredNodeId).toBeNull();
    expect(interactionOn(board, { ...touched, hoveredNodeId: 'cluster:cost' }, () => 'cluster:cost').hoveredNodeId).toBe('cluster:cost');
  });

  test('keeps the pointer on a research balloon as long as the graph shows it', () => {
    const hovering = { ...untouchedInteraction(), hoveredNodeId: 'research:R1' };
    const hoveredWith = (research: ReturnType<typeof exampleResearch>[]) => interactionOn(exampleBoard({ ideas, research }), hovering, ({ id }) => id).hoveredNodeId;

    expect(hoveredWith([exampleResearch('R1')])).toBe('research:R1');
    expect(hoveredWith([exampleResearch('R1', { state: 'running' })])).toBeNull();
    expect(hoveredWith([exampleResearch('R2')])).toBeNull();
  });
});
