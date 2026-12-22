import { type Simulation, forceLink, forceSimulation } from 'd3-force';
import type { Board } from '../../shared/board.ts';
import { type ControlPoint, routeEdges } from './edgeRouting.ts';
import type { NodeBox, Size } from './GraphViewport.ts';
import {
  type GraphEdge,
  type GraphNode,
  type LayoutGroup,
  type Point,
  betweenGroupsForce,
  groupKeyOf,
  measureGroups,
  separateGroups,
  withinClusterForce,
} from './layoutForces.ts';
import { type PlacedGraph, startingPosition } from './StartingPosition.ts';

const FIRST_LAYOUT_STEPS = 300;
const SPEED_LOST_PER_STEP = 0.45;
const COOLING_PER_STEP = 0.03;
const BUILDS_ON_GAP_PIXELS = 40;
const OTHER_LINK_GAP_PIXELS = 90;
const BUILDS_ON_STRENGTH = 0.4;
const OTHER_LINK_STRENGTH = 0.2;

/** How hard the graph moves after a change, as d3-force's alpha. */
const HEAT = { full: 1, regrouped: 0.5, changed: 0.15, dragging: 0.12, settled: 0.05 } as const;

export interface MeasuredBalloon extends Size {
  pinned:        boolean;
  openClusterId: string | null;
}

/** The moving part of the graph: where every balloon lies and every line bends, and how a change sets them in motion. */
export class GraphLayout {
  private readonly simulation: Simulation<GraphNode, GraphEdge>;
  private readonly nodesById = new Map<string, GraphNode>();
  private readonly lastPlaces = new Map<string, Point>();
  private readonly controlPoints = new Map<string, ControlPoint>();
  private edges:               GraphEdge[] = [];
  private crossGroupEdges:     GraphEdge[] = [];
  private area:                Size = { width: 800, height: 600 };
  private isLaidOut = false;
  private draggedNodeId:       string | null = null;

  private readonly linkForce = forceLink<GraphNode, GraphEdge>([])
    .id((node) => node.id)
    .distance((edge) => {
      // SAFETY: forceLink resolves each edge's source and target ids to their nodes before it asks for a distance.
      const source = edge.source as GraphNode;
      // SAFETY: as above, the target is resolved to its node by then.
      const target = edge.target as GraphNode;

      return (source.width + target.width) / 2 + (edge.kind === 'buildsOn' ? BUILDS_ON_GAP_PIXELS : OTHER_LINK_GAP_PIXELS);
    })
    .strength((edge) => (edge.kind === 'buildsOn' ? BUILDS_ON_STRENGTH : OTHER_LINK_STRENGTH));

  constructor(private readonly onMoved: () => void) {
    this.simulation = forceSimulation<GraphNode, GraphEdge>([])
      .force('link', this.linkForce)
      .force('withinCluster', withinClusterForce())
      .force('betweenGroups', betweenGroupsForce({ crossEdges: () => this.crossGroupEdges, areaSize: () => this.area }))
      .velocityDecay(SPEED_LOST_PER_STEP)
      .alphaDecay(COOLING_PER_STEP)
      .on('tick', () => this.finishStep());
  }

  hasBeenLaidOut(): boolean {
    return this.isLaidOut;
  }

  boxes(): Map<string, NodeBox> {
    return new Map([...this.nodesById.values()].map((node) => [node.id, boxOf(node)]));
  }

  boxOf(nodeId: string): NodeBox | null {
    const node = this.nodesById.get(nodeId);

    return node?.x === undefined || node.y === undefined ? null : boxOf(node);
  }

  groups(): LayoutGroup[] {
    return measureGroups([...this.nodesById.values()]);
  }

  bendOf(edgeId: string): ControlPoint | undefined {
    return this.controlPoints.get(edgeId);
  }

  lastPlaceOf(nodeId: string): Point | undefined {
    return this.lastPlaces.get(nodeId);
  }

  update(balloons: Map<string, MeasuredBalloon>, edges: GraphEdge[], board: Board): void {
    const previousNodes = new Set(this.nodesById.keys());
    const previousEdges = new Set(this.edges.map((edge) => edge.id));
    const previousGroups = new Map([...this.nodesById.values()].map((node) => [node.id, groupKeyOf(node)]));

    this.edges = edges;
    this.syncNodes(balloons, board);
    this.syncEdges();

    const isRegrouped = [...this.nodesById.values()].some((node) => previousGroups.has(node.id) && previousGroups.get(node.id) !== groupKeyOf(node));
    const isChanged = !holdsExactly(previousNodes, [...this.nodesById.keys()]) || !holdsExactly(previousEdges, edges.map((edge) => edge.id));

    if (!this.isLaidOut) this.layOutAtOnce();
    else if (isRegrouped) this.heatTo(HEAT.regrouped);
    else if (isChanged) this.heatTo(HEAT.changed);
    else this.finishStep();
  }

  resize(area: Size, sizeOf: (nodeId: string) => Size): void {
    this.area = area;

    for (const node of this.nodesById.values()) Object.assign(node, sizeOf(node.id));

    if (this.isLaidOut) this.heatTo(HEAT.changed);
  }

  isDragging(nodeId: string): boolean {
    return this.draggedNodeId === nodeId;
  }

  startDragging(nodeId: string): void {
    this.draggedNodeId = nodeId;
    this.simulation.alphaTarget(HEAT.dragging).restart();
  }

  dragTo(nodeId: string, { x, y }: Point): void {
    const node = this.isDragging(nodeId) ? this.nodesById.get(nodeId) : undefined;

    if (node) Object.assign(node, { fx: x, fy: y });
  }

  letGo(nodeId: string): void {
    if (!this.isDragging(nodeId)) return;
    const node = this.nodesById.get(nodeId);

    if (node) Object.assign(node, { fx: null, fy: null });
    this.draggedNodeId = null;
    this.simulation.alphaTarget(0);
  }

  private syncNodes(balloons: Map<string, MeasuredBalloon>, board: Board): void {
    // A cluster that opens leaves the graph in the same change in which its members enter from where it lay.
    const placesBefore = this.boxes();

    for (const nodeId of this.nodesById.keys()) {
      if (balloons.has(nodeId)) continue;
      this.letGo(nodeId);
      this.nodesById.delete(nodeId);
    }

    const graph: PlacedGraph = {
      board,
      edges:          this.edges,
      area:           this.area,
      hasBeenLaidOut: this.isLaidOut,
      placeOf:        (nodeId) => this.boxOf(nodeId) ?? placesBefore.get(nodeId),
      lastPlaceOf:    (nodeId) => this.lastPlaces.get(nodeId),
      random:         Math.random,
    };

    for (const [nodeId, { pinned, openClusterId, width, height }] of balloons) {
      const node = this.nodesById.get(nodeId);

      if (node) Object.assign(node, { pinned, openClusterId, width, height });
      else this.nodesById.set(nodeId, { id: nodeId, pinned, openClusterId, width, height, ...startingPosition(nodeId, graph) });
    }

    this.simulation.nodes([...this.nodesById.values()]);
  }

  private syncEdges(): void {
    const edgeIds = new Set(this.edges.map((edge) => edge.id));

    for (const edgeId of this.controlPoints.keys()) if (!edgeIds.has(edgeId)) this.controlPoints.delete(edgeId);

    const staysInGroup = (edge: GraphEdge) => {
      const source = this.nodesById.get(edge.sourceId);
      const target = this.nodesById.get(edge.targetId);

      return source !== undefined && target !== undefined && groupKeyOf(source) === groupKeyOf(target);
    };

    this.crossGroupEdges = this.edges.filter((edge) => !staysInGroup(edge));
    // forceLink replaces the ids in the edges it is given by nodes, so it gets copies.
    this.linkForce.links(this.edges.filter(staysInGroup).map((edge) => ({ ...edge, source: edge.sourceId, target: edge.targetId })));
  }

  /** The first graph appears in place instead of flying apart on screen. */
  private layOutAtOnce(): void {
    this.simulation.alpha(HEAT.full);

    for (let i = 0; i < FIRST_LAYOUT_STEPS; i++) {
      this.simulation.tick();
      this.keepApart();
    }

    this.isLaidOut = this.nodesById.size > 0;
    this.finishStep();
    this.simulation.alpha(HEAT.settled).restart();
  }

  private heatTo(heat: number): void {
    this.simulation.alpha(Math.max(this.simulation.alpha(), heat)).restart();
  }

  private finishStep(): void {
    this.keepApart();

    for (const node of this.nodesById.values()) this.lastPlaces.set(node.id, placeOf(node));
    this.onMoved();
  }

  /** Runs after each step of movement, so no velocity carries clusters back into each other afterwards. */
  private keepApart(): void {
    separateGroups([...this.nodesById.values()]);
    routeEdges(this.controlPoints, this.edges, this.nodesById);
  }
}

/** The simulation gives every node a place as soon as it takes it in. */
function placeOf({ x = 0, y = 0 }: GraphNode): Point {
  return { x, y };
}

function boxOf(node: GraphNode): NodeBox {
  return { ...placeOf(node), width: node.width, height: node.height };
}

function holdsExactly(ids: Set<string>, others: string[]): boolean {
  return ids.size === others.length && others.every((id) => ids.has(id));
}
