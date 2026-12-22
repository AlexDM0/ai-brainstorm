import { describe, expect, test } from 'bun:test';
import { untouchedInteraction } from './Interaction.ts';
import { type DecorationSource, nodeDecorations } from './NodeDecorations.ts';
import { exampleBoard, exampleIdea, exampleLink } from './testing/ExampleBoard.ts';

/** Several marks can fall on one balloon. The cases that matter are the marks that exclude each other. */

const board = exampleBoard({
  ideas: [exampleIdea('base'), exampleIdea('cost'), exampleIdea('time'), exampleIdea('held', { place: 'parked' })],
  links: [exampleLink('cost', 'buildsOn', 'base'), exampleLink('held', 'buildsOn', 'base'), exampleLink('time', 'pullsAgainst', 'held')],
});

function marksWith(fields: Partial<DecorationSource>): Record<string, string[]> {
  const source = { board, interaction: untouchedInteraction(), freshIdeaIds: [], found: null, visibleNodeIds: ['base', 'cost', 'time'], nodeIdOf: (ideaId: string) => (ideaId === 'held' ? null : ideaId), ...fields };

  return Object.fromEntries(nodeDecorations(source).classesByNode);
}

describe('nodeDecorations', () => {
  test('marks nothing on a graph that nobody touches', () => {
    expect(marksWith({})).toEqual({});
  });

  test('stacks marks on one balloon', () => {
    expect(marksWith({ freshIdeaIds: ['cost', 'held'], interaction: { ...untouchedInteraction(), hoveredNodeId: 'cost', selectedNodeIds: ['cost'] } })).toEqual({ cost: ['fresh', 'hovered', 'selected'] });
  });

  test('shows the cut and what it touches instead of the hover', () => {
    const interaction = { ...untouchedInteraction(), hoveredNodeId: 'base', pendingCut: { ideaId: 'base', to: 'parked' as const, dependentIds: ['cost', 'held'] } };

    expect(marksWith({ interaction })).toEqual({ base: ['cutting'], cost: ['affected'] });
  });

  test('keeps the other matches out of the quiet', () => {
    expect(marksWith({ found: { matches: ['cost', 'time'], matchIndex: 1 } })).toEqual({ base: ['quiet'], time: ['quiet', 'found'] });
  });

  test('makes all quiet when nothing matches', () => {
    expect(marksWith({ found: { matches: [], matchIndex: 0 } })).toEqual({ base: ['quiet'], cost: ['quiet'], time: ['quiet'] });
  });

  test('highlights what a held idea was linked to, in both directions', () => {
    expect(marksWith({ interaction: { ...untouchedInteraction(), hoveredRowId: 'held' } })).toEqual({ base: ['highlighted'], time: ['highlighted'] });
  });
});
