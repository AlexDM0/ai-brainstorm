import { type Simulation, forceLink, forceSimulation } from 'd3-force';
import type { Board, Idea } from '../shared/board.ts';
import {
  type GraphEdge,
  type GraphNode,
  type Point,
  betweenGroupsForce,
  clusterHeaderHeight,
  clusterPadding,
  groupKeyOf,
  measureGroups,
  separateGroups,
  withinClusterForce,
} from './layoutForces.ts';
import { type ControlPoint, curveTowards, routeEdges } from './edgeRouting.ts';
import { authorDots, escapeHtml, icon } from './markup.ts';

export interface GraphCallbacks {
  onHoverNode(nodeId: string | null): void;
  onClickNode(nodeId: string, event: PointerEvent): void;
  onClickBackground(): void;
  onFoldCluster(clusterId: string): void;
}

export interface NodeBox {
  x:      number;
  y:      number;
  width:  number;
  height: number;
}

const clusterNodePrefix = 'cluster:';
const researchNodePrefix = 'research:';

const edgeClass: Record<GraphEdge['kind'], string> = {
  buildsOn:      'builds-on',
  pullsAgainst:  'pulls-against',
  alternativeTo: 'alternative-to',
  research:      'research-of',
};

const viewMargin = 24;
const minimumScale = 0.2;
const foldBelowScale = 0.45;
const unfoldAboveScale = 0.55;
const maximumScale = 2.5;
const calmRestartAlpha = 0.15;
const regroupRestartAlpha = 0.5;
const svgNamespace = 'http://www.w3.org/2000/svg';

export function clusterNodeId(clusterId: string): string {
  return `${clusterNodePrefix}${clusterId}`;
}

export function ideaIdOfNode(nodeId: string): string | null {
  return nodeId.startsWith(clusterNodePrefix) || nodeId.startsWith(researchNodePrefix) ? null : nodeId;
}

export function researchIdOfNode(nodeId: string): string | null {
  return nodeId.startsWith(researchNodePrefix) ? nodeId.slice(researchNodePrefix.length) : null;
}

function weightOf(dependentCount: number): number {
  if (dependentCount >= 4) return 3;

  if (dependentCount >= 2) return 2;

  return 1;
}

export class GraphView {
  private readonly simulation:   Simulation<GraphNode, GraphEdge>;
  private readonly nodesById = new Map<string, GraphNode>();
  private readonly edgeElements = new Map<string, SVGPathElement>();
  private readonly clusterElements = new Map<string, HTMLElement>();
  private readonly lastPositions = new Map<string, Point>();
  private readonly tickListeners = new Set<() => void>();
  private edges:                 GraphEdge[] = [];
  private readonly controlPoints = new Map<string, ControlPoint>();
  private crossGroupEdges:       GraphEdge[] = [];
  private groupKeysByNode = new Map<string, string>();
  private openClusterLabels = new Map<string, string>();
  private width = 800;
  private height = 600;
  private hasLaidOut = false;
  private renamingIdeaId:        string | null = null;
  private readonly world:        HTMLElement;
  private view = { scale: 1, offsetX: 0, offsetY: 0 };
  /** Fits every group in view on each step until User zooms or pans; then the view stays where User put it. */
  private followsFit = true;
  private zoomedOut = false;
  private lastBoard:             Board | null = null;
  private readonly viewListeners = new Set<(followsFit: boolean) => void>();
  private readonly edgeLayer:    SVGSVGElement;
  private readonly clusterLayer: HTMLElement;
  private readonly balloonLayer: HTMLElement;
  private readonly ghostElement: HTMLElement;

  constructor(private readonly area: HTMLElement, private readonly callbacks: GraphCallbacks) {
    this.edgeLayer = document.createElementNS(svgNamespace, 'svg');
    this.edgeLayer.classList.add('edge-layer');
    this.edgeLayer.innerHTML = `<defs><marker id="arrow-builds-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0,1 L10,5 L0,9 z" class="arrow-head" /></marker></defs>`;
    this.clusterLayer = createElement('div', 'cluster-layer');
    this.balloonLayer = createElement('div', 'balloon-layer');
    this.ghostElement = createElement('div', 'balloon ghost');
    this.ghostElement.hidden = true;
    this.balloonLayer.append(this.ghostElement);
    this.world = createElement('div', 'graph-world');
    this.world.append(this.edgeLayer, this.clusterLayer, this.balloonLayer);
    area.prepend(this.world);

    const isBackground = (target: EventTarget | null) =>
      target === area || target === this.world || target === this.balloonLayer || target === this.edgeLayer || target === this.clusterLayer;

    let panStart: { clientX: number; clientY: number; moved: boolean } | null = null;
    area.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !isBackground(event.target)) return;
      panStart = { clientX: event.clientX, clientY: event.clientY, moved: false };
      area.setPointerCapture(event.pointerId);
    });
    area.addEventListener('pointermove', (event) => {
      if (!panStart) return;
      const deltaX = event.clientX - panStart.clientX;
      const deltaY = event.clientY - panStart.clientY;

      if (!panStart.moved && Math.hypot(deltaX, deltaY) < 4) return;
      panStart.moved = true;
      area.classList.add('panning');
      this.panBy(deltaX, deltaY);
      panStart.clientX = event.clientX;
      panStart.clientY = event.clientY;
    });
    area.addEventListener('pointerup', (event) => {
      if (!panStart) return;
      const wasPan = panStart.moved;
      panStart = null;
      area.classList.remove('panning');

      if (!wasPan && isBackground(event.target)) this.callbacks.onClickBackground();
    });
    // Scrolling zooms around the pointer; dragging the background pans. A pinch arrives as a scroll with Ctrl held and
    // small steps, so it gets a stronger factor than a mouse wheel's notches.
    area.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const areaBounds = area.getBoundingClientRect();
        const pixelDelta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
        const sensitivity = event.ctrlKey ? 0.01 : 0.002;

        this.zoomAround(Math.exp(-pixelDelta * sensitivity), event.clientX - areaBounds.left, event.clientY - areaBounds.top);
      },
      { passive: false },
    );

    this.simulation = forceSimulation<GraphNode, GraphEdge>([])
      .force(
        'link',
        forceLink<GraphNode, GraphEdge>([])
          .id((node) => node.id)
          .distance((edge) => {
            // SAFETY: forceLink resolves each edge's source and target ids to their nodes before it asks for a distance.
            const source = edge.source as GraphNode;
            // SAFETY: as above, the target is resolved to its node by then.
            const target = edge.target as GraphNode;

            return (source.width + target.width) / 2 + (edge.kind === 'buildsOn' ? 40 : 90);
          })
          .strength((edge) => (edge.kind === 'buildsOn' ? 0.4 : 0.2)),
      )
      .force('withinCluster', withinClusterForce())
      .force(
        'betweenGroups',
        betweenGroupsForce({
          crossEdges: () => this.crossGroupEdges,
          areaSize:   () => ({ width: this.width, height: this.height }),
        }),
      )
      .velocityDecay(0.45)
      .alphaDecay(0.03)
      .on('tick', () => this.draw());

    new ResizeObserver(() => this.resize()).observe(area);
    this.resize();
  }

  onViewChange(listener: (followsFit: boolean) => void): void {
    this.viewListeners.add(listener);
  }

  zoomBy(factor: number): void {
    this.zoomAround(factor, this.width / 2, this.height / 2);
  }

  fitToView(): void {
    this.followsFit = true;
    this.foldWhenZoomedOut();
    this.fitView();
    this.announceView();
  }

  private zoomAround(factor: number, anchorX: number, anchorY: number): void {
    const scale = Math.min(Math.max(this.view.scale * factor, minimumScale), maximumScale);
    const applied = scale / this.view.scale;
    this.view = {
      scale,
      offsetX: anchorX - (anchorX - this.view.offsetX) * applied,
      offsetY: anchorY - (anchorY - this.view.offsetY) * applied,
    };
    this.followsFit = false;
    this.announceView();
    this.foldWhenZoomedOut();
  }

  /** Folds every cluster below one zoom level and opens them again above a higher one, so it does not flicker between. */
  private foldWhenZoomedOut(): void {
    const zoomedOut = !this.followsFit && (this.zoomedOut ? this.view.scale < unfoldAboveScale : this.view.scale < foldBelowScale);

    if (zoomedOut === this.zoomedOut) return;
    this.zoomedOut = zoomedOut;

    if (this.lastBoard) this.update(this.lastBoard);
  }

  private panBy(deltaX: number, deltaY: number): void {
    this.view = { ...this.view, offsetX: this.view.offsetX + deltaX, offsetY: this.view.offsetY + deltaY };
    this.followsFit = false;
    this.announceView();
  }

  private announceView(): void {
    this.applyView();

    for (const listener of this.tickListeners) listener();

    for (const listener of this.viewListeners) listener(this.followsFit);
  }

  private applyView(): void {
    this.world.style.transform = `translate(${this.view.offsetX}px, ${this.view.offsetY}px) scale(${this.view.scale})`;
  }

  onTick(listener: () => void): void {
    this.tickListeners.add(listener);
  }

  boxOf(nodeId: string): NodeBox | null {
    const node = this.nodesById.get(nodeId);

    if (!node || node.x === undefined || node.y === undefined) return null;
    const { scale, offsetX, offsetY } = this.view;

    return { x: node.x * scale + offsetX, y: node.y * scale + offsetY, width: node.width * scale, height: node.height * scale };
  }

  nodeIdOfIdea(idea: Idea, board: Board): string | null {
    if (idea.place !== 'board') return null;
    const cluster = idea.clusterId ? board.clusters.find((candidate) => candidate.id === idea.clusterId) : undefined;

    return cluster && (cluster.folded || this.zoomedOut) ? clusterNodeId(cluster.id) : idea.id;
  }

  visibleNodeIds(): string[] {
    return [...this.nodesById.keys()];
  }

  update(board: Board): void {
    this.lastBoard = board;
    // Zoomed out by hand, every cluster folds into one balloon, so the overview shows the subjects.
    const foldedClusterIds = new Set(board.clusters.filter((cluster) => cluster.folded || this.zoomedOut).map((cluster) => cluster.id));
    const onBoard = board.ideas.filter((idea) => idea.place === 'board');
    const nodeIdOf = new Map<string, string>();

    for (const idea of onBoard) {
      nodeIdOf.set(idea.id, idea.clusterId && foldedClusterIds.has(idea.clusterId) ? clusterNodeId(idea.clusterId) : idea.id);
    }

    const dependentCounts = new Map<string, number>();

    for (const link of board.links) {
      if (link.kind === 'buildsOn' && nodeIdOf.has(link.from) && nodeIdOf.has(link.to)) {
        dependentCounts.set(link.to, (dependentCounts.get(link.to) ?? 0) + 1);
      }
    }

    const wantedNodes = new Map<string, { content: string; signature: string; classes: string[]; pinned: boolean; ideaId: string | null; foldedClusterId: string | null; openClusterId: string | null; author: string }>();

    for (const idea of onBoard) {
      const nodeId = nodeIdOf.get(idea.id)!;

      if (nodeId !== idea.id) continue;
      const weight = idea.pinned ? 3 : weightOf(dependentCounts.get(idea.id) ?? 0);
      const content = `${idea.pinned ? icon('pin', 13) : ''}<span class="balloon-label">${escapeHtml(idea.label)}</span>`;
      wantedNodes.set(nodeId, {
        content,
        signature:       `${content}|${weight}`,
        classes:         [`weight-${weight}`, ...(idea.proposedCutReason ? ['proposed-cut'] : [])],
        pinned:          idea.pinned,
        ideaId:          idea.id,
        foldedClusterId: null,
        openClusterId:   idea.clusterId,
        author:          idea.author,
      });
    }

    for (const cluster of board.clusters) {
      if (!foldedClusterIds.has(cluster.id)) continue;
      const members = onBoard.filter((idea) => idea.clusterId === cluster.id);

      if (members.length === 0) continue;
      const authors = new Set(members.map((member) => member.author));
      const content = `${authorDots([...authors])}<span class="balloon-label">${escapeHtml(cluster.label)} · ${members.length}</span>`;
      wantedNodes.set(clusterNodeId(cluster.id), {
        content,
        signature:       content,
        classes:         ['folded-cluster'],
        pinned:          false,
        ideaId:          null,
        foldedClusterId: cluster.id,
        openClusterId:   null,
        author:          'folded',
      });
    }

    // Finished research joins the graph as a node of its own, tied to the balloons it is about.
    const researchOnBoard = board.research.filter((item) => item.state === 'done');

    for (const item of researchOnBoard) {
      const content = `${icon('search', 12, 2.4)}<span class="balloon-label">${escapeHtml(item.id)} · ${escapeHtml(item.title || item.question)}</span>`;

      wantedNodes.set(`${researchNodePrefix}${item.id}`, {
        content,
        signature:       content,
        classes:         ['research-node'],
        pinned:          false,
        ideaId:          null,
        foldedClusterId: null,
        openClusterId:   null,
        author:          'research',
      });
    }

    const wantedEdges = new Map<string, GraphEdge>();

    for (const item of researchOnBoard) {
      for (const ideaId of item.ideaIds) {
        const targetId = nodeIdOf.get(ideaId);

        if (!targetId) continue;
        const sourceId = `${researchNodePrefix}${item.id}`;
        const edgeId = [sourceId, targetId].sort().join('|');

        wantedEdges.set(edgeId, { id: edgeId, kind: 'research', sourceId, targetId, source: sourceId, target: targetId });
      }
    }

    for (const link of board.links) {
      const sourceId = nodeIdOf.get(link.from);
      const targetId = nodeIdOf.get(link.to);

      if (!sourceId || !targetId || sourceId === targetId) continue;
      const edgeId = [sourceId, targetId].sort().join('|');
      const existing = wantedEdges.get(edgeId);

      if (existing && existing.kind !== 'buildsOn') continue;
      wantedEdges.set(edgeId, { id: edgeId, kind: link.kind, sourceId, targetId, source: sourceId, target: targetId });
    }

    let structureChanged = false;

    for (const [nodeId, node] of this.nodesById) {
      if (wantedNodes.has(nodeId)) continue;
      structureChanged = true;
      this.nodesById.delete(nodeId);
      node.element.classList.add('leaving');
      setTimeout(() => node.element.remove(), 220);
    }

    for (const [nodeId, wanted] of wantedNodes) {
      let node = this.nodesById.get(nodeId);

      if (!node) {
        structureChanged = true;
        const element = createElement('button', 'balloon');
        element.type = 'button';
        element.dataset.nodeId = nodeId;

        if (this.hasLaidOut) element.classList.add('entering');
        this.attachPointerHandlers(element, nodeId);
        this.balloonLayer.append(element);
        node = { id: nodeId, ideaId: wanted.ideaId, foldedClusterId: wanted.foldedClusterId, openClusterId: wanted.openClusterId, pinned: wanted.pinned, width: 0, height: 0, element, contentSignature: '' };
        const start = this.startingPosition(nodeId, board, wantedEdges);
        node.x = start.x;
        node.y = start.y;
        this.nodesById.set(nodeId, node);
      }

      node.pinned = wanted.pinned;
      node.openClusterId = wanted.openClusterId;
      node.element.dataset.author = wanted.author;

      for (const className of ['weight-1', 'weight-2', 'weight-3', 'proposed-cut', 'folded-cluster', 'research-node']) {
        node.element.classList.toggle(className, wanted.classes.includes(className));
      }

      if (node.contentSignature !== wanted.signature && (this.renamingIdeaId === null || node.ideaId !== this.renamingIdeaId)) {
        node.element.innerHTML = wanted.content;
        node.contentSignature = wanted.signature;
      }
    }

    for (const node of this.nodesById.values()) {
      node.width = node.element.offsetWidth;
      node.height = node.element.offsetHeight;
    }

    const previousEdgeIds = new Set(this.edges.map((edge) => edge.id));

    if (previousEdgeIds.size !== wantedEdges.size || [...wantedEdges.keys()].some((edgeId) => !previousEdgeIds.has(edgeId))) {
      structureChanged = true;
    }

    this.edges = [...wantedEdges.values()];
    this.syncEdgeElements();

    this.openClusterLabels = new Map(
      board.clusters
        .filter((cluster) => !cluster.folded && onBoard.some((idea) => idea.clusterId === cluster.id))
        .map((cluster) => [cluster.id, cluster.label]),
    );
    this.syncClusterElements();

    const nodes = [...this.nodesById.values()];
    const groupKeys = new Map(nodes.map((node) => [node.id, groupKeyOf(node)]));

    const regrouped = this.hasLaidOut && [...groupKeys].some(([nodeId, groupKey]) => {
      const previous = this.groupKeysByNode.get(nodeId);

      return previous !== undefined && previous !== groupKey;
    });

    this.groupKeysByNode = groupKeys;

    const sameGroup = (edge: GraphEdge) => {
      const source = this.nodesById.get(edge.sourceId);
      const target = this.nodesById.get(edge.targetId);

      return source !== undefined && target !== undefined && groupKeyOf(source) === groupKeyOf(target);
    };

    this.crossGroupEdges = this.edges.filter((edge) => !sameGroup(edge));
    this.simulation.nodes(nodes);
    this.simulation
      .force<ReturnType<typeof forceLink<GraphNode, GraphEdge>>>('link')!
      .links(this.edges.filter(sameGroup).map((edge) => ({ ...edge, source: edge.sourceId, target: edge.targetId })));

    if (!this.hasLaidOut) {
      this.simulation.alpha(1);

      for (let i = 0; i < 300; i++) {
        this.simulation.tick();
        this.separateGroups();
        routeEdges(this.controlPoints, this.edges, this.nodesById);
      }

      this.hasLaidOut = this.nodesById.size > 0;
      this.draw();
      this.simulation.alpha(0.05).restart();
    } else if (regrouped) {
      this.simulation.alpha(Math.max(this.simulation.alpha(), regroupRestartAlpha)).restart();
    } else if (structureChanged) {
      this.simulation.alpha(Math.max(this.simulation.alpha(), calmRestartAlpha)).restart();
    } else {
      this.draw();
    }
  }

  setNodeClasses(classesByNode: Map<string, string[]>): void {
    const stateClasses = ['hovered', 'selected', 'cutting', 'affected', 'fresh', 'quiet', 'highlighted', 'found'];

    for (const node of this.nodesById.values()) {
      const wanted = classesByNode.get(node.id) ?? [];

      for (const className of stateClasses) node.element.classList.toggle(className, wanted.includes(className));
    }
  }

  setAffectedEdges(nodeId: string | null, affectedNodeIds: Set<string>): void {
    for (const edge of this.edges) {
      const affected = nodeId !== null && ((edge.sourceId === nodeId && affectedNodeIds.has(edge.targetId)) || (edge.targetId === nodeId && affectedNodeIds.has(edge.sourceId)));
      this.edgeElements.get(edge.id)?.classList.toggle('affected', affected);
    }
  }

  /** Shows a dashed balloon where an idea sat before it left the board. */
  showGhost(ideaId: string | null, label: string): void {
    const position = ideaId ? this.lastPositions.get(ideaId) : undefined;

    if (!position) {
      this.ghostElement.hidden = true;

      return;
    }

    this.ghostElement.textContent = label;
    this.ghostElement.hidden = false;
    const width = this.ghostElement.offsetWidth;
    const height = this.ghostElement.offsetHeight;
    this.ghostElement.style.transform = `translate(${position.x - width / 2}px, ${position.y - height / 2}px)`;
  }

  /** Replaces the balloon's label with an input; Enter commits, Escape or blur cancels. */
  startRename(ideaId: string, onCommit: (label: string) => void, onCancel: () => void): void {
    const node = this.nodesById.get(ideaId);
    const labelElement = node?.element.querySelector('.balloon-label');

    if (!node || !labelElement) return;
    this.renamingIdeaId = ideaId;
    const input = document.createElement('input');
    input.className = 'rename-input';
    input.value = labelElement.textContent ?? '';
    input.size = Math.max(input.value.length, 4);
    labelElement.replaceWith(input);
    node.element.classList.add('renaming');
    let finished = false;

    const finish = (commit: boolean) => {
      if (finished) return;
      finished = true;
      this.renamingIdeaId = null;
      node.element.classList.remove('renaming');
      node.contentSignature = '';
      const value = input.value.trim();

      if (commit && value) onCommit(value);
      else onCancel();
    };

    input.addEventListener('input', () => {
      input.size = Math.max(input.value.length, 4);
    });
    input.addEventListener('keydown', (event) => {
      event.stopPropagation();

      if (event.key === 'Enter') finish(true);

      if (event.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(false));
    input.addEventListener('pointerdown', (event) => event.stopPropagation());
    input.focus();
    input.select();
  }

  private startingPosition(nodeId: string, board: Board, edges: Map<string, GraphEdge>): Point {
    const remembered = this.lastPositions.get(nodeId);

    if (remembered) return { ...remembered };
    const jitter = () => (Math.random() - 0.5) * 60;

    if (nodeId.startsWith(clusterNodePrefix)) {
      const clusterId = nodeId.slice(clusterNodePrefix.length);

      const memberPositions = board.ideas.flatMap((idea): Point[] => {
        if (idea.clusterId !== clusterId) return [];
        const position = this.nodesById.get(idea.id) ?? this.lastPositions.get(idea.id);

        return position?.x !== undefined && position.y !== undefined ? [{ x: position.x, y: position.y }] : [];
      });

      if (memberPositions.length) return averageOf(memberPositions);
    } else {
      const idea = board.ideas.find((candidate) => candidate.id === nodeId);
      const foldedHome = idea?.clusterId ? this.nodesById.get(clusterNodeId(idea.clusterId)) : undefined;

      if (foldedHome?.x !== undefined) return { x: foldedHome.x + jitter(), y: foldedHome.y! + jitter() };
    }

    const neighbourPositions = [...edges.values()].flatMap((edge): Point[] => {
      if (edge.sourceId !== nodeId && edge.targetId !== nodeId) return [];
      const neighbour = this.nodesById.get(edge.sourceId === nodeId ? edge.targetId : edge.sourceId);

      return neighbour?.x !== undefined && neighbour.y !== undefined ? [{ x: neighbour.x, y: neighbour.y }] : [];
    });

    if (neighbourPositions.length) {
      const center = averageOf(neighbourPositions);

      return { x: center.x + jitter() * 1.5, y: center.y + jitter() * 1.5 };
    }

    const angle = Math.random() * Math.PI * 2;
    const radius = this.hasLaidOut ? Math.min(this.width, this.height) * 0.35 : 40;

    return { x: this.width / 2 + Math.cos(angle) * radius, y: this.height / 2 + Math.sin(angle) * radius };
  }

  private attachPointerHandlers(element: HTMLElement, nodeId: string): void {
    let dragStart: { clientX: number; clientY: number; moved: boolean } | null = null;
    element.addEventListener('pointerenter', () => this.callbacks.onHoverNode(nodeId));
    element.addEventListener('pointerleave', () => this.callbacks.onHoverNode(null));
    element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      dragStart = { clientX: event.clientX, clientY: event.clientY, moved: false };
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener('pointermove', (event) => {
      const node = this.nodesById.get(nodeId);

      if (!dragStart || !node) return;
      const distance = Math.hypot(event.clientX - dragStart.clientX, event.clientY - dragStart.clientY);

      if (!dragStart.moved && distance < 4) return;

      if (!dragStart.moved) {
        dragStart.moved = true;
        element.classList.add('dragging');
        this.simulation.alphaTarget(0.12).restart();
      }

      const areaBounds = this.area.getBoundingClientRect();
      node.fx = (event.clientX - areaBounds.left - this.view.offsetX) / this.view.scale;
      node.fy = (event.clientY - areaBounds.top - this.view.offsetY) / this.view.scale;
    });
    element.addEventListener('pointerup', (event) => {
      const node = this.nodesById.get(nodeId);

      if (!dragStart) return;
      const wasDrag = dragStart.moved;
      dragStart = null;
      element.classList.remove('dragging');

      if (wasDrag && node) {
        node.fx = null;
        node.fy = null;
        this.simulation.alphaTarget(0);
      } else {
        this.callbacks.onClickNode(nodeId, event);
      }
    });
  }

  private syncEdgeElements(): void {
    const wantedIds = new Set(this.edges.map((edge) => edge.id));

    for (const [edgeId, element] of this.edgeElements) {
      if (wantedIds.has(edgeId)) continue;
      element.remove();
      this.edgeElements.delete(edgeId);
      this.controlPoints.delete(edgeId);
    }

    for (const edge of this.edges) {
      let element = this.edgeElements.get(edge.id);

      if (!element) {
        element = document.createElementNS(svgNamespace, 'path');
        this.edgeLayer.append(element);
        this.edgeElements.set(edge.id, element);
      }

      element.setAttribute('class', `edge ${edgeClass[edge.kind]}`);

      if (edge.kind === 'buildsOn') element.setAttribute('marker-end', 'url(#arrow-builds-on)');
      else element.removeAttribute('marker-end');
    }
  }

  private syncClusterElements(): void {
    for (const [clusterId, element] of this.clusterElements) {
      if (this.openClusterLabels.has(clusterId)) continue;
      element.remove();
      this.clusterElements.delete(clusterId);
    }

    for (const [clusterId, label] of this.openClusterLabels) {
      let element = this.clusterElements.get(clusterId);

      if (!element) {
        element = createElement('div', 'cluster-outline');
        const header = createElement('button', 'cluster-header');
        header.type = 'button';
        header.addEventListener('click', () => this.callbacks.onFoldCluster(clusterId));
        element.append(header);
        this.clusterLayer.append(element);
        this.clusterElements.set(clusterId, element);
      }

      element.querySelector('.cluster-header')!.innerHTML = `${icon('chevronDown', 12)}<span>${escapeHtml(label)}</span>`;
    }
  }

  private resize(): void {
    this.width = this.area.clientWidth;
    this.height = this.area.clientHeight;

    // A hidden graph measures its balloons as zero-sized; measure again once it shows.
    for (const node of this.nodesById.values()) {
      node.width = node.element.offsetWidth;
      node.height = node.element.offsetHeight;
    }

    if (this.hasLaidOut) this.simulation.alpha(Math.max(this.simulation.alpha(), 0.15)).restart();
  }

  /** Runs after each step of movement, so no velocity carries clusters back into each other afterwards. */
  private separateGroups(): void {
    separateGroups([...this.nodesById.values()]);
  }

  /** Zooms out just enough to show every group, and centres them; it never zooms in past full size. */
  private fitView(): void {
    if (!this.followsFit || this.width <= 0 || this.height <= 0) return;
    const groups = measureGroups([...this.nodesById.values()]);

    if (groups.length === 0) return;
    const left = Math.min(...groups.map((group) => group.left));
    const right = Math.max(...groups.map((group) => group.right));
    const top = Math.min(...groups.map((group) => group.top));
    const bottom = Math.max(...groups.map((group) => group.bottom));
    const scale = Math.min(1, (this.width - viewMargin * 2) / (right - left), (this.height - viewMargin * 2) / (bottom - top));
    this.view = {
      scale,
      offsetX: this.width / 2 - ((left + right) / 2) * scale,
      offsetY: this.height / 2 - ((top + bottom) / 2) * scale,
    };
    this.applyView();
  }

  private draw(): void {
    this.separateGroups();
    routeEdges(this.controlPoints, this.edges, this.nodesById);
    this.fitView();

    for (const node of this.nodesById.values()) {
      node.element.style.transform = `translate(${node.x! - node.width / 2}px, ${node.y! - node.height / 2}px)`;
      this.lastPositions.set(node.id, { x: node.x!, y: node.y! });
    }

    for (const edge of this.edges) {
      const element = this.edgeElements.get(edge.id);
      const source = this.nodesById.get(edge.sourceId);
      const target = this.nodesById.get(edge.targetId);

      if (!element || source?.x === undefined || target?.x === undefined) continue;
      const control = this.controlPoints.get(edge.id);

      if (control) element.setAttribute('d', curveTowards(source, control, target, edge.kind === 'buildsOn'));
    }

    for (const [clusterId, element] of this.clusterElements) {
      const members = [...this.nodesById.values()].filter((node) => node.openClusterId === clusterId);

      if (members.length === 0) continue;
      const left = Math.min(...members.map((node) => node.x! - node.width / 2)) - clusterPadding;
      const right = Math.max(...members.map((node) => node.x! + node.width / 2)) + clusterPadding;
      const top = Math.min(...members.map((node) => node.y! - node.height / 2)) - clusterPadding - clusterHeaderHeight;
      const bottom = Math.max(...members.map((node) => node.y! + node.height / 2)) + clusterPadding;
      element.style.transform = `translate(${left}px, ${top}px)`;
      element.style.width = `${right - left}px`;
      element.style.height = `${bottom - top}px`;
    }

    for (const listener of this.tickListeners) listener();
  }
}

function averageOf(positions: Point[]): Point {
  return {
    x: positions.reduce((sum, position) => sum + position.x, 0) / positions.length,
    y: positions.reduce((sum, position) => sum + position.y, 0) / positions.length,
  };
}

function createElement<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, className: string): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  element.className = className;

  return element;
}
