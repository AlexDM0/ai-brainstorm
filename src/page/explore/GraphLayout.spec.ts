import { describe, expect, test } from 'bun:test';
import type { Board } from '../../shared/board.ts';
import { GraphLayout } from './GraphLayout.ts';
import { exampleBoard, exampleIdea } from './testing/ExampleBoard.ts';

/** A balloon can go or come in the middle of anything: while User drags it, or with the cluster that it lay in. */

const board = exampleBoard({ ideas: [exampleIdea('tokens', { clusterId: 'cost' }), exampleIdea('time', { clusterId: 'cost' }), exampleIdea('outcomes')] });
const size = { width: 100, height: 32 };

function show(layout: GraphLayout, shown: Board, balloons: Record<string, string | null>): void {
  layout.update(new Map(Object.entries(balloons).map(([nodeId, openClusterId]) => [nodeId, { ...size, pinned: false, openClusterId }])), [], shown);
}

describe('GraphLayout', () => {
  test('lets the members of a cluster come out of its balloon, though they were never on the graph', () => {
    const layout = new GraphLayout(() => {});
    show(layout, board, { 'cluster:cost': null, outcomes: null });
    const home = layout.boxOf('cluster:cost');
    show(layout, board, { tokens: 'cost', time: 'cost', outcomes: null });

    for (const nodeId of ['tokens', 'time']) {
      const box = layout.boxOf(nodeId);

      expect(Math.hypot((box?.x ?? 0) - (home?.x ?? 0), (box?.y ?? 0) - (home?.y ?? 0))).toBeLessThan(60);
    }
  });

  test('ends the drag of a balloon that goes, and does not hold it when it comes back', () => {
    const layout = new GraphLayout(() => {});
    show(layout, board, { outcomes: null });
    const before = layout.boxOf('outcomes');
    layout.startDragging('outcomes');
    show(layout, board, {});
    expect(layout.isDragging('outcomes')).toBe(false);

    show(layout, board, { outcomes: null });
    layout.dragTo('outcomes', { x: 900, y: 900 });
    show(layout, board, { outcomes: null });
    expect(layout.boxOf('outcomes')).toEqual(before);
  });
});
