import { describe, expect, test } from 'bun:test';
import { type GraphNode, type LayoutGroup, clusterHeaderHeight, clusterPadding, measureGroups, separateGroups } from './layoutForces.ts';

/** The hard rule of the layout: clusters and loose balloons never lie over each other, and a cluster moves as one. */

function nodeAt(id: string, x: number, y: number, openClusterId: string | null = null): GraphNode {
  return { id, x, y, vx: 0, vy: 0, openClusterId, pinned: false, width: 100, height: 32 };
}

function overlap(first: LayoutGroup, second: LayoutGroup): boolean {
  return first.left < second.right && second.left < first.right && first.top < second.bottom && second.top < first.bottom;
}

describe('measureGroups', () => {
  test('takes a cluster with its padding and header as one, and a loose balloon as it is', () => {
    const [cluster, loose] = measureGroups([nodeAt('a', 0, 0, 'cost'), nodeAt('b', 200, 0, 'cost'), nodeAt('c', 500, 0)]);

    expect(cluster).toMatchObject({ isCluster: true, left: -50 - clusterPadding, right: 250 + clusterPadding, top: -16 - clusterPadding - clusterHeaderHeight, bottom: 16 + clusterPadding });
    expect(loose).toMatchObject({ isCluster: false, left: 450, right: 550, top: -16, bottom: 16 });
  });
});

describe('separateGroups', () => {
  test('moves overlapping groups apart and keeps the members of a cluster in formation', () => {
    const nodes = [nodeAt('a', 0, 0, 'cost'), nodeAt('b', 130, 0, 'cost'), nodeAt('c', 40, 10)];
    separateGroups(nodes);
    const [cluster, loose] = measureGroups(nodes);

    expect(cluster && loose && overlap(cluster, loose)).toBe(false);
    expect((nodes[1]?.x ?? 0) - (nodes[0]?.x ?? 0)).toBeCloseTo(130);
    expect(nodes[1]?.y).toBe(nodes[0]?.y);
  });

  test('leaves groups with room between them alone', () => {
    const nodes = [nodeAt('a', 0, 0), nodeAt('b', 400, 0)];
    separateGroups(nodes);

    expect(nodes.map(({ x }) => x)).toEqual([0, 400]);
  });
});
