import { escapeHtml, htmlElement, icon } from '../markup.ts';
import { type ControlPoint, curveTowards } from './edgeRouting.ts';
import type { BalloonContent } from './GraphContent.ts';
import type { NodeBox, Size } from './GraphViewport.ts';
import type { GraphEdge, LayoutGroup, Point } from './layoutForces.ts';
import { openRenameField } from './RenameField.ts';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const LEAVING_MILLISECONDS = 220;
const CONTENT_CLASSES = ['weight-1', 'weight-2', 'weight-3', 'proposed-cut', 'folded-cluster', 'research-node'];
const STATE_CLASSES = ['hovered', 'selected', 'cutting', 'affected', 'fresh', 'quiet', 'highlighted', 'found'];

const EDGE_CLASS: Record<GraphEdge['kind'], string> = {
  buildsOn:      'builds-on',
  pullsAgainst:  'pulls-against',
  alternativeTo: 'alternative-to',
  research:      'research-of',
};

const EDGE_LAYER_MARKUP = '<defs><marker id="arrow-builds-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0,1 L10,5 L0,9 z" class="arrow-head" /></marker></defs>';

interface Balloon {
  element:     HTMLElement;
  shownMarkup: string;
}

/** The elements of the graph: balloons, lines and cluster outlines, made from the content and put where the layout says. */
export class GraphDrawing {
  private readonly world = htmlElement('<div class="graph-world"></div>');
  private readonly clusterLayer = htmlElement('<div class="cluster-layer"></div>');
  private readonly balloonLayer = htmlElement('<div class="balloon-layer"></div>');
  private readonly ghost = htmlElement('<div class="balloon ghost" hidden></div>');
  private readonly edgeLayer = document.createElementNS(SVG_NAMESPACE, 'svg');
  private readonly balloons = new Map<string, Balloon>();
  private readonly edgeElements = new Map<string, SVGPathElement>();
  private readonly clusterElements = new Map<string, HTMLElement>();
  private edges:          GraphEdge[] = [];
  private renamingNodeId: string | null = null;

  constructor(private readonly area: HTMLElement, private readonly onFoldCluster: (clusterId: string) => void) {
    this.edgeLayer.classList.add('edge-layer');
    this.edgeLayer.innerHTML = EDGE_LAYER_MARKUP;
    this.balloonLayer.append(this.ghost);
    this.world.append(this.edgeLayer, this.clusterLayer, this.balloonLayer);
    area.prepend(this.world);
  }

  isBackground(target: EventTarget | null): boolean {
    return [this.area, this.world, this.balloonLayer, this.edgeLayer, this.clusterLayer].some((layer) => layer === target);
  }

  // ——— What there is ———

  nodeIds(): string[] {
    return [...this.balloons.keys()];
  }

  sizeOf(nodeId: string): Size {
    const element = this.balloons.get(nodeId)?.element;

    return { width: element?.offsetWidth ?? 0, height: element?.offsetHeight ?? 0 };
  }

  removeBalloonsExcept(contents: Map<string, BalloonContent>): void {
    for (const [nodeId, { element }] of this.balloons) {
      if (contents.has(nodeId)) continue;
      this.balloons.delete(nodeId);
      element.classList.add('leaving');
      setTimeout(() => element.remove(), LEAVING_MILLISECONDS);
    }
  }

  /** Makes the balloon when it is new, and then hands it to `onNew`. */
  showBalloon(nodeId: string, content: BalloonContent, onNew: (element: HTMLElement) => void): void {
    const balloon = this.balloons.get(nodeId) ?? this.newBalloon(nodeId, onNew);
    balloon.element.dataset.author = content.author;

    for (const className of CONTENT_CLASSES) balloon.element.classList.toggle(className, content.classes.includes(className));

    if (balloon.shownMarkup === content.markup || nodeId === this.renamingNodeId) return;
    balloon.element.innerHTML = content.markup;
    balloon.shownMarkup = content.markup;
  }

  showEdges(edges: GraphEdge[]): void {
    const edgeIds = new Set(edges.map((edge) => edge.id));
    this.edges = edges;

    for (const [edgeId, element] of this.edgeElements) {
      if (edgeIds.has(edgeId)) continue;
      element.remove();
      this.edgeElements.delete(edgeId);
    }

    for (const edge of edges) {
      const element = this.edgeElements.get(edge.id) ?? this.newEdge(edge.id);
      element.setAttribute('class', `edge ${EDGE_CLASS[edge.kind]}`);

      if (edge.kind === 'buildsOn') element.setAttribute('marker-end', 'url(#arrow-builds-on)');
      else element.removeAttribute('marker-end');
    }
  }

  showClusters(labels: Map<string, string>): void {
    for (const [clusterId, element] of this.clusterElements) {
      if (labels.has(clusterId)) continue;
      element.remove();
      this.clusterElements.delete(clusterId);
    }

    for (const [clusterId, label] of labels) {
      const header = (this.clusterElements.get(clusterId) ?? this.newCluster(clusterId)).firstElementChild;

      if (header) header.innerHTML = `${icon('chevronDown', 12)}<span>${escapeHtml(label)}</span>`;
    }
  }

  // ——— How it stands out ———

  setNodeClasses(classesByNode: Map<string, string[]>): void {
    for (const [nodeId, { element }] of this.balloons) {
      const wanted = classesByNode.get(nodeId) ?? [];

      for (const className of STATE_CLASSES) element.classList.toggle(className, wanted.includes(className));
    }
  }

  /** Marks the lines between a balloon and those that a cut would touch. */
  setAffectedEdges(nodeId: string | null, affectedNodeIds: Set<string>): void {
    for (const { id, sourceId, targetId } of this.edges) {
      const isAffected = (sourceId === nodeId && affectedNodeIds.has(targetId)) || (targetId === nodeId && affectedNodeIds.has(sourceId));
      this.edgeElements.get(id)?.classList.toggle('affected', isAffected);
    }
  }

  /** Shows a dashed balloon where an idea sat before it left the board. */
  showGhost(label: string, place: Point): void {
    this.ghost.textContent = label;
    this.ghost.hidden = false;
    this.ghost.style.transform = centredAt({ ...place, width: this.ghost.offsetWidth, height: this.ghost.offsetHeight });
  }

  hideGhost(): void {
    this.ghost.hidden = true;
  }

  startRename(nodeId: string, onCommit: (label: string) => void, onCancel: () => void): void {
    const balloon = this.balloons.get(nodeId);

    if (!balloon) return;

    const finishWith = (settle: () => void) => {
      this.renamingNodeId = null;
      balloon.shownMarkup = '';
      settle();
    };

    const isOpen = openRenameField(balloon.element, {
      onCommit: (label) => finishWith(() => onCommit(label)),
      onCancel: () => finishWith(onCancel),
    });

    if (isOpen) this.renamingNodeId = nodeId;
  }

  // ——— Where it is ———

  applyView(cssTransform: string): void {
    this.world.style.transform = cssTransform;
  }

  place(boxes: Map<string, NodeBox>, bendOf: (edgeId: string) => ControlPoint | undefined, groups: LayoutGroup[]): void {
    for (const [nodeId, { element }] of this.balloons) {
      const box = boxes.get(nodeId);

      if (box) element.style.transform = centredAt(box);
    }

    for (const edge of this.edges) {
      const source = boxes.get(edge.sourceId);
      const target = boxes.get(edge.targetId);
      const bend = bendOf(edge.id);

      if (source && target && bend) this.edgeElements.get(edge.id)?.setAttribute('d', curveTowards(source, bend, target, edge.kind === 'buildsOn'));
    }

    for (const { members, left, right, top, bottom } of groups) {
      const outline = this.clusterElements.get(members[0]?.openClusterId ?? '');

      if (!outline) continue;
      outline.style.transform = `translate(${left}px, ${top}px)`;
      outline.style.width = `${right - left}px`;
      outline.style.height = `${bottom - top}px`;
    }
  }

  private newBalloon(nodeId: string, onNew: (element: HTMLElement) => void): Balloon {
    const element = htmlElement('<button class="balloon" type="button"></button>');
    const balloon = { element, shownMarkup: '' };
    element.dataset.nodeId = nodeId;
    this.balloonLayer.append(element);
    this.balloons.set(nodeId, balloon);
    onNew(element);

    return balloon;
  }

  private newEdge(edgeId: string): SVGPathElement {
    const element = document.createElementNS(SVG_NAMESPACE, 'path');
    this.edgeLayer.append(element);
    this.edgeElements.set(edgeId, element);

    return element;
  }

  private newCluster(clusterId: string): HTMLElement {
    const element = htmlElement('<div class="cluster-outline"><button class="cluster-header" type="button"></button></div>');
    element.firstElementChild?.addEventListener('click', () => this.onFoldCluster(clusterId));
    this.clusterLayer.append(element);
    this.clusterElements.set(clusterId, element);

    return element;
  }
}

function centredAt({ x, y, width, height }: NodeBox): string {
  return `translate(${x - width / 2}px, ${y - height / 2}px)`;
}
