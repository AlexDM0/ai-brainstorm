import type { Board, Idea } from '../../shared/board.ts';
import { type OpenDetail, type Span, shiftToClear } from '../DetailPlacement.ts';
import { graphContent, nodeIdOfIdea } from './GraphContent.ts';
import { GraphDrawing } from './GraphDrawing.ts';
import { GraphLayout } from './GraphLayout.ts';
import { GraphViewport, type NodeBox, type Size } from './GraphViewport.ts';
import type { LayoutGroup, Point } from './layoutForces.ts';
import { followPointerDrag } from './PointerDrag.ts';

const PIXELS_PER_WHEEL_LINE = 16;
const WHEEL_SENSITIVITY = 0.002;

// A pinch arrives as a scroll with Ctrl held and small steps, so it needs a stronger factor than a mouse wheel.
const PINCH_SENSITIVITY = 0.01;

const GLIDE_SHARE_PER_STEP = 0.12;

interface GraphViewOptions {
  area: HTMLElement;
  openDetail(): OpenDetail | null;
  onClickNode(nodeId: string, event: PointerEvent): void;
  onClickBackground(): void;
  onFoldCluster(clusterId: string): void;
  /** Balloons lie elsewhere on screen, because they moved or the view did. */
  onMoved(): void;
  onViewChange(followsFit: boolean): void;
  /** Zoom folded or unfolded the clusters, so other balloons are on screen. */
  onZoomFold(): void;
}

/** The live graph: shows a board, lets User drag, zoom and pan it, and tells what the pointer does to a balloon. */
export class GraphView {
  private readonly viewport = new GraphViewport();
  private readonly layout = new GraphLayout(() => this.draw());
  private readonly drawing: GraphDrawing;
  private lastBoard:        Board | null = null;
  /** As last measured; a graph that is not on screen has none. */
  private areaSize:         Size = { width: 0, height: 0 };

  constructor(private readonly options: GraphViewOptions) {
    const { area } = options;
    this.drawing = new GraphDrawing(area, options.onFoldCluster);

    followPointerDrag(area, {
      draggingClass: 'panning',
      startsAt:      (target) => this.drawing.isBackground(target),
      onDrag:        (_event, deltaX, deltaY) => {
        this.viewport.panBy(deltaX, deltaY);
        this.announceView();
      },
      onClick: () => options.onClickBackground(),
    });
    area.addEventListener('wheel', (event) => this.zoomWithWheel(event), { passive: false });
    new ResizeObserver(() => this.resize()).observe(area);
    this.resize();
  }

  update(board: Board): void {
    this.lastBoard = board;
    const { balloons, edges, openClusterLabels } = graphContent(board, this.viewport.showsOnlySubjects());
    this.drawing.removeBalloonsExcept(balloons);

    for (const [nodeId, content] of balloons) this.drawing.showBalloon(nodeId, content, (element) => this.admit(nodeId, element));
    this.drawing.showEdges(edges);
    this.drawing.showClusters(openClusterLabels);

    const measured = new Map([...balloons].map(([nodeId, { pinned, openClusterId }]) => [nodeId, { pinned, openClusterId, ...this.drawing.sizeOf(nodeId) }]));
    this.layout.update(measured, edges, board);
  }

  // ——— Zoom and pan ———

  zoomBy(factor: number): void {
    const { width, height } = this.areaSize;
    this.zoomAround(factor, { x: width / 2, y: height / 2 });
  }

  fitToView(): void {
    this.viewport.followFit();
    this.foldWhenZoomedOut();
    this.settleView();
  }

  /** Goes to a cluster that only zoom folded, near enough to show its ideas. */
  zoomToCluster(clusterId: string): void {
    if (!this.viewport.showsOnlySubjects()) return;
    this.viewport.followFit(clusterId);
    this.foldWhenZoomedOut();
    this.settleView();
  }

  /** Puts the view where it belongs once the detail has opened or closed. */
  settleView(): void {
    this.viewport.fit(this.followedGroups(this.layout.groups()), this.areaSize);
    this.announceView();
  }

  // ——— Where things are ———

  boxOf(nodeId: string): NodeBox | null {
    const box = this.layout.boxOf(nodeId);

    return box && this.viewport.boxInArea(box);
  }

  spanInWindow(nodeId: string): Span | null {
    const box = this.boxOf(nodeId);

    if (!box) return null;
    const middle = this.options.area.getBoundingClientRect().left + box.x;

    return { left: middle - box.width / 2, right: middle + box.width / 2 };
  }

  nodeIdOfIdea(idea: Idea, board: Board): string | null {
    return nodeIdOfIdea(idea, board.clusters, this.viewport.showsOnlySubjects());
  }

  visibleNodeIds(): string[] {
    return this.drawing.nodeIds();
  }

  // ——— How it stands out ———

  setNodeClasses(classesByNode: Map<string, string[]>): void {
    this.drawing.setNodeClasses(classesByNode);
  }

  setAffectedEdges(nodeId: string | null, affectedNodeIds: Set<string>): void {
    this.drawing.setAffectedEdges(nodeId, affectedNodeIds);
  }

  /** Shows where an idea lay before it left the board; none when it never lay on this page's graph. */
  showGhost(idea: Idea | null): void {
    const place = idea ? this.layout.lastPlaceOf(idea.id) : undefined;

    if (idea && place) this.drawing.showGhost(idea.label, place);
    else this.drawing.hideGhost();
  }

  startRename(ideaId: string, onCommit: (label: string) => void, onCancel: () => void): void {
    this.drawing.startRename(ideaId, onCommit, onCancel);
  }

  // ——— Inside ———

  private admit(nodeId: string, element: HTMLElement): void {
    if (this.layout.hasBeenLaidOut()) element.classList.add('entering');
    followPointerDrag(element, {
      draggingClass: 'dragging',
      onStart:       () => {
        this.viewport.letGoOfCluster();
        this.layout.startDragging(nodeId);
      },
      onDrag:  (event) => this.layout.dragTo(nodeId, this.viewport.pointInGraph(this.pointInArea(event))),
      onEnd:   () => this.layout.letGo(nodeId),
      onClick: (event) => this.options.onClickNode(nodeId, event),
    });
  }

  private zoomWithWheel(event: WheelEvent): void {
    event.preventDefault();
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * PIXELS_PER_WHEEL_LINE : event.deltaY;
    this.zoomAround(Math.exp(-pixels * (event.ctrlKey ? PINCH_SENSITIVITY : WHEEL_SENSITIVITY)), this.pointInArea(event));
  }

  private zoomAround(factor: number, anchor: Point): void {
    this.viewport.zoomAround(factor, anchor);
    this.announceView();
    this.foldWhenZoomedOut();
  }

  /** Zoomed out by hand, every cluster folds into one balloon, so the overview shows the subjects. */
  private foldWhenZoomedOut(): void {
    if (!this.viewport.noticeZoomLevel() || !this.lastBoard) return;
    this.update(this.lastBoard);
    this.options.onZoomFold();
  }

  private followedGroups(groups: LayoutGroup[]): LayoutGroup[] {
    const clusterId = this.viewport.followedClusterId();

    return clusterId === null ? groups : groups.filter(({ members }) => members[0]?.openClusterId === clusterId);
  }

  private announceView(): void {
    this.applyView();
    this.options.onMoved();
    this.options.onViewChange(this.viewport.followsFit());
  }

  private applyView(): void {
    this.viewport.shiftBy(this.neededShift());
    this.drawing.applyView(this.viewport.cssTransform());
  }

  /** The detail never covers its own balloon, wherever the layout or User takes it. */
  private neededShift(): number {
    const detail = this.options.openDetail();
    const idea = this.lastBoard?.ideas.find(({ id }) => id === detail?.ideaId);
    const nodeId = idea && this.lastBoard ? this.nodeIdOfIdea(idea, this.lastBoard) : null;

    // Were the view to move while User drags the balloon towards the detail, the balloon would run away from the pointer.
    if (!detail || !nodeId || this.layout.isDragging(nodeId) || this.areaSize.width === 0) return 0;
    const balloon = this.spanInWindow(nodeId);

    return balloon ? shiftToClear(balloon, detail, this.options.area.getBoundingClientRect()) : 0;
  }

  /** A hidden graph measures its balloons as zero-sized, so they are measured again once it shows. */
  private resize(): void {
    this.areaSize = { width: this.options.area.clientWidth, height: this.options.area.clientHeight };
    this.layout.resize(this.areaSize, (nodeId) => this.drawing.sizeOf(nodeId));
  }

  private draw(): void {
    const groups = this.layout.groups();
    // A view that jumped to its new fit would take the balloon away from under User's eyes.
    this.viewport.fit(this.followedGroups(groups), this.areaSize, this.options.openDetail() ? GLIDE_SHARE_PER_STEP : 1);
    this.applyView();
    this.drawing.place(this.layout.boxes(), (edgeId) => this.layout.bendOf(edgeId), groups);
    this.options.onMoved();
  }

  private pointInArea({ clientX, clientY }: MouseEvent): Point {
    const bounds = this.options.area.getBoundingClientRect();

    return { x: clientX - bounds.left, y: clientY - bounds.top };
  }
}
