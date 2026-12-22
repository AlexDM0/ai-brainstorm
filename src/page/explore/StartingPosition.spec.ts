import { describe, expect, test } from 'bun:test';
import type { GraphEdge, Point } from './layoutForces.ts';
import { type PlacedGraph, startingPosition } from './StartingPosition.ts';
import { exampleBoard, exampleIdea } from './testing/ExampleBoard.ts';

/** A balloon that enters far from where it belongs flies over the whole graph. The order of the places to try matters. */

const board = exampleBoard({ ideas: [exampleIdea('tokens', { clusterId: 'cost' }), exampleIdea('time', { clusterId: 'cost' }), exampleIdea('outcomes')] });

function edgeBetween(sourceId: string, targetId: string): GraphEdge {
  return { id: `${sourceId}|${targetId}`, kind: 'buildsOn', sourceId, targetId, source: sourceId, target: targetId };
}

/** With 0.5 as the random number nothing is jittered. */
function graphWith(fields: Partial<PlacedGraph>, places: Record<string, Point> = {}, lastPlaces: Record<string, Point> = {}): PlacedGraph {
  const placesById = new Map(Object.entries(places));
  const lastPlacesById = new Map(Object.entries(lastPlaces));

  return { board, edges: [], area: { width: 1000, height: 600 }, hasBeenLaidOut: true, placeOf: (nodeId) => placesById.get(nodeId), lastPlaceOf: (nodeId) => lastPlacesById.get(nodeId), random: () => 0.5, ...fields };
}

describe('startingPosition', () => {
  test('returns a balloon to where it was, whatever it is linked to', () => {
    const graph = graphWith({ edges: [edgeBetween('tokens', 'outcomes')] }, { outcomes: { x: 1, y: 1 } }, { tokens: { x: 70, y: 80 } });

    expect(startingPosition('tokens', graph)).toEqual({ x: 70, y: 80 });
  });

  test('puts a cluster that folds in the middle of its members', () => {
    expect(startingPosition('cluster:cost', graphWith({}, { tokens: { x: 0, y: 0 } }, { time: { x: 100, y: 40 } }))).toEqual({ x: 50, y: 20 });
  });

  test('lets a member come out of the folded balloon', () => {
    expect(startingPosition('tokens', graphWith({}, { 'cluster:cost': { x: 30, y: 40 } }))).toEqual({ x: 30, y: 40 });
  });

  test('puts a new idea in the middle of what it is linked to', () => {
    const graph = graphWith({ edges: [edgeBetween('outcomes', 'tokens'), edgeBetween('time', 'outcomes'), edgeBetween('time', 'tokens')] }, { tokens: { x: 10, y: 10 }, time: { x: 30, y: 50 } });

    expect(startingPosition('outcomes', graph)).toEqual({ x: 20, y: 30 });
  });

  test('puts an idea without ties near the middle at first, and further out later', () => {
    const distanceWhen = (hasBeenLaidOut: boolean) => {
      const { x, y } = startingPosition('outcomes', graphWith({ hasBeenLaidOut }));

      return Math.round(Math.hypot(x - 500, y - 300));
    };

    expect([distanceWhen(false), distanceWhen(true)]).toEqual([40, 210]);
  });
});
