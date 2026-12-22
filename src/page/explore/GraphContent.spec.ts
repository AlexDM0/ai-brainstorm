import { describe, expect, test } from 'bun:test';
import { graphContent, nodeIdOfIdea } from './GraphContent.ts';
import { exampleBoard, exampleCluster, exampleIdea, exampleLink, exampleResearch } from './testing/ExampleBoard.ts';

/** What of a board is on the graph. Folding is where it gets hard: links must then lead to the cluster, once. */

const clustered = exampleBoard({
  ideas:    [exampleIdea('tokens', { clusterId: 'cost' }), exampleIdea('time', { clusterId: 'cost', author: 'claude' }), exampleIdea('outcomes')],
  links:    [exampleLink('tokens', 'buildsOn', 'outcomes'), exampleLink('time', 'buildsOn', 'outcomes'), exampleLink('tokens', 'buildsOn', 'time')],
  clusters: [exampleCluster('cost', false)],
});

const folded = { ...clustered, clusters: [exampleCluster('cost', true)] };

describe('graphContent', () => {
  test('leaves out ideas that are not on the board, with their links', () => {
    const board = exampleBoard({ ideas: [exampleIdea('here'), exampleIdea('gone', { place: 'parked' }), exampleIdea('soon', { place: 'arrived' })], links: [exampleLink('here', 'buildsOn', 'gone')] });
    const { balloons, edges } = graphContent(board, false);

    expect([...balloons.keys()]).toEqual(['here']);
    expect(edges).toEqual([]);
  });

  test('shows an open cluster by its members and its label', () => {
    const { balloons, edges, openClusterLabels } = graphContent(clustered, false);

    expect([...balloons].map(([nodeId, { openClusterId }]) => [nodeId, openClusterId])).toEqual([['tokens', 'cost'], ['time', 'cost'], ['outcomes', null]]);
    expect(edges).toHaveLength(3);
    expect([...openClusterLabels]).toEqual([['cost', 'cost']]);
  });

  test('puts one balloon and one line in the place of a folded cluster', () => {
    const { balloons, edges, openClusterLabels } = graphContent(folded, false);

    expect([...balloons.keys()]).toEqual(['outcomes', 'cluster:cost']);
    expect(balloons.get('cluster:cost')?.markup).toContain('cost · 2');
    expect(edges.map(({ sourceId, targetId }) => [sourceId, targetId])).toEqual([['cluster:cost', 'outcomes']]);
    expect(openClusterLabels.size).toBe(0);
  });

  test('folds every cluster for the overview, and leaves no outline', () => {
    const { balloons, openClusterLabels } = graphContent(clustered, true);

    expect([...balloons.keys()]).toEqual(['outcomes', 'cluster:cost']);
    expect(openClusterLabels.size).toBe(0);
  });

  test('shows no balloon for a folded cluster without ideas on the board', () => {
    expect(graphContent(exampleBoard({ clusters: [exampleCluster('cost', true)] }), false).balloons.size).toBe(0);
  });

  test('makes an idea heavier by how many build on it, and heaviest when pinned', () => {
    const dependents = ['a', 'b', 'c', 'd'].map((id) => exampleIdea(id));

    const classesWith = (count: number, pinned = false) =>
      graphContent(exampleBoard({ ideas: [exampleIdea('base', { pinned }), ...dependents], links: dependents.slice(0, count).map(({ id }) => exampleLink(id, 'buildsOn', 'base')) }), false).balloons.get('base')?.classes;

    expect([0, 1, 2, 3, 4].map((count) => classesWith(count))).toEqual([['weight-1'], ['weight-1'], ['weight-2'], ['weight-2'], ['weight-3']]);
    expect(classesWith(0, true)).toEqual(['weight-3']);
  });

  test('shows a tension between two balloons over a link that says one builds on the other', () => {
    const links = [exampleLink('tokens', 'buildsOn', 'outcomes'), exampleLink('outcomes', 'pullsAgainst', 'time')];

    for (const ordered of [links, [...links].reverse()]) {
      expect(graphContent({ ...folded, links: ordered }, false).edges.map(({ kind }) => kind)).toEqual(['pullsAgainst']);
    }
  });

  test('shows research once it is done, tied to its ideas on the board', () => {
    const board = { ...clustered, links: [], research: [exampleResearch('R1', { ideaIds: ['tokens', 'gone'] }), exampleResearch('R2', { state: 'running', ideaIds: ['time'] })] };
    const { balloons, edges } = graphContent(board, false);

    expect([...balloons.keys()].slice(3)).toEqual(['research:R1']);
    expect(edges.map(({ kind, sourceId, targetId }) => [kind, sourceId, targetId])).toEqual([['research', 'research:R1', 'tokens']]);
  });

  test('escapes what an idea is called', () => {
    expect(graphContent(exampleBoard({ ideas: [exampleIdea('odd', { label: '<b>odd</b>' })] }), false).balloons.get('odd')?.markup).not.toContain('<b>');
  });
});

describe('nodeIdOfIdea', () => {
  test('gives no balloon to an idea in a folded cluster that left the board', () => {
    expect(nodeIdOfIdea(exampleIdea('tokens', { clusterId: 'cost', place: 'parked' }), folded.clusters, false)).toBeNull();
  });
});
