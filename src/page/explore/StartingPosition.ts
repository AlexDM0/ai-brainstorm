import type { Board } from '../../shared/board.ts';
import type { Size } from './GraphViewport.ts';
import type { GraphEdge, Point } from './layoutForces.ts';
import { NodeIdUtil } from './utils/NodeIdUtil.ts';

const JITTER_PIXELS = 60;
const NEIGHBOUR_JITTER_FACTOR = 1.5;
const FIRST_LAYOUT_RADIUS_PIXELS = 40;
const NEWCOMER_RADIUS_SHARE = 0.35;

export interface PlacedGraph {
  board:          Board;
  edges:          GraphEdge[];
  area:           Size;
  hasBeenLaidOut: boolean;
  /** Where a balloon lies that is on the graph, or was until this change. */
  placeOf(nodeId: string): Point | undefined;
  /** Where a balloon last lay, also after it left. */
  lastPlaceOf(nodeId: string): Point | undefined;
  /** Between 0 and 1. */
  random(): number;
}

/** Where a new balloon enters: where it was before, else by what it belongs to, else somewhere around the middle. */
export function startingPosition(nodeId: string, graph: PlacedGraph): Point {
  const lastPlace = graph.lastPlaceOf(nodeId);

  if (lastPlace) return { ...lastPlace };

  return besideItsCluster(nodeId, graph) ?? besideItsNeighbours(nodeId, graph) ?? aroundTheMiddle(graph);
}

function besideItsCluster(nodeId: string, graph: PlacedGraph): Point | null {
  const clusterId = NodeIdUtil.clusterIdIn(nodeId);

  if (clusterId !== null) {
    return averageOf(graph.board.ideas.flatMap((idea) => (idea.clusterId === clusterId ? graph.placeOf(idea.id) ?? graph.lastPlaceOf(idea.id) ?? [] : [])));
  }

  const idea = graph.board.ideas.find((candidate) => candidate.id === nodeId);
  const foldedHome = idea?.clusterId ? graph.placeOf(NodeIdUtil.ofCluster(idea.clusterId)) : undefined;

  return foldedHome ? jittered(foldedHome, JITTER_PIXELS, graph) : null;
}

function besideItsNeighbours(nodeId: string, graph: PlacedGraph): Point | null {
  const center = averageOf(graph.edges.flatMap((edge) => {
    if (edge.sourceId !== nodeId && edge.targetId !== nodeId) return [];

    return graph.placeOf(edge.sourceId === nodeId ? edge.targetId : edge.sourceId) ?? [];
  }));

  return center && jittered(center, JITTER_PIXELS * NEIGHBOUR_JITTER_FACTOR, graph);
}

function aroundTheMiddle({ area, hasBeenLaidOut, random }: PlacedGraph): Point {
  const angle = random() * Math.PI * 2;
  const radius = hasBeenLaidOut ? Math.min(area.width, area.height) * NEWCOMER_RADIUS_SHARE : FIRST_LAYOUT_RADIUS_PIXELS;

  return { x: area.width / 2 + Math.cos(angle) * radius, y: area.height / 2 + Math.sin(angle) * radius };
}

function jittered(point: Point, spread: number, { random }: PlacedGraph): Point {
  return { x: point.x + (random() - 0.5) * spread, y: point.y + (random() - 0.5) * spread };
}

function averageOf(points: Point[]): Point | null {
  if (points.length === 0) return null;

  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
}
