import { describe, expect, test } from 'bun:test';
import { type ControlPoint, curveTowards, routeEdges } from './edgeRouting.ts';
import type { GraphEdge, GraphNode } from './layoutForces.ts';

/** A line must stay clear of balloons it does not belong to, and its arrow must show beside the balloon it points at. */

function nodeAt(id: string, x: number, y: number): GraphNode {
  return { id, x, y, vx: 0, vy: 0, openClusterId: null, pinned: false, width: 100, height: 32 };
}

const edge: GraphEdge = { id: 'a|b', kind: 'buildsOn', sourceId: 'a', targetId: 'b', source: 'a', target: 'b' };

function routed(nodes: GraphNode[], steps: number): ControlPoint | undefined {
  const controls = new Map<string, ControlPoint>();
  const nodesById = new Map(nodes.map((node) => [node.id, node]));

  for (let i = 0; i < steps; i++) routeEdges(controls, [edge], nodesById);

  return controls.get(edge.id);
}

describe('routeEdges', () => {
  test('keeps a line straight when nothing is near', () => {
    const control = routed([nodeAt('a', 0, 0), nodeAt('b', 400, 0)], 50);

    expect(control?.x).toBeCloseTo(200);
    expect(control?.y).toBeCloseTo(0);
  });

  test('bends a line away from a balloon beside it, and pushes the balloon the other way', () => {
    const beside = nodeAt('c', 200, 30);
    const control = routed([nodeAt('a', 0, 0), nodeAt('b', 400, 0), beside], 50);

    expect(control?.y).toBeLessThan(-5);
    expect(beside.vy).toBeGreaterThan(0);
  });

  test('leaves out a line of which one end is not on the graph', () => {
    expect(routed([nodeAt('a', 0, 0)], 1)).toBeUndefined();
  });
});

describe('curveTowards', () => {
  const source = { x: 0, y: 0, width: 100, height: 32 };
  const target = { x: 400, y: 0, width: 100, height: 32 };
  const control = { x: 200, y: 0, velocityX: 0, velocityY: 0 };

  test('runs from middle to middle', () => {
    expect(curveTowards(source, control, target)).toBe('M 0 0 Q 200 0 400 0');
  });

  test('stops an arrow just outside its target', () => {
    const endX = Number(curveTowards(source, control, target, true).split(' ').at(-2));

    expect(endX).toBeLessThan(350);
    expect(endX).toBeGreaterThan(330);
  });
});
