import type { Action, Board, HoldingPlace, Idea, Phase } from '../../shared/board.ts';
import { partOf } from '../markup.ts';
import type { OpenDetail, Span } from '../DetailPlacement.ts';
import { cutNotice, keyHint, mergeButton, proposedCutPopover } from './BalloonOverlays.ts';
import { type ExploreCommand, exploreCommandFor } from './ExploreCommand.ts';
import { FindBox } from './FindBox.ts';
import { GraphView } from './GraphView.ts';
import { HoldingLists } from './HoldingLists.ts';
import { interactionOn, pendingCutOf, selectionAfterClick, untouchedInteraction } from './Interaction.ts';
import { legend } from './Legend.ts';
import { nodeDecorations } from './NodeDecorations.ts';
import { OverlayLayer } from './OverlayLayer.ts';
import { PointerTarget } from './PointerTarget.ts';
import { PossibilitiesRow } from './PossibilitiesRow.ts';
import { RecentChanges } from './RecentChanges.ts';
import { matchingNodeIds } from './Search.ts';
import { type BoardRequest, IdeaRequestUtil } from './utils/IdeaRequestUtil.ts';
import { NodeIdUtil } from './utils/NodeIdUtil.ts';
import { ZoomControls } from './ZoomControls.ts';

const ZOOM_STEP = 1.25;

interface ExploreViewOptions {
  container: HTMLElement;
  act(actions: Action[], message?: string): void;
  undo(): void;
  openDetail(): OpenDetail | null;
  /** Shows what is known of one idea, clear of its balloon. */
  showDetail(ideaId: string, balloon: Span | null): void;
  closeDetail(): void;
  showResearch(researchId: string): void;
  researchSection(board: Board): HTMLElement;
  /** Puts the whole page back to what the board says. */
  rerenderPage(): void;
}

/** Exploring: the live graph with its overlays, possibilities row and holding lists, and what pointer and keys do there. */
export class ExploreView {
  private board:      Board | null = null;
  private shownPhase: Phase | null = null;
  private interaction = untouchedInteraction();

  private readonly emptyState:    HTMLElement;
  private readonly graph:         GraphView;
  private readonly overlays:      OverlayLayer;
  private readonly possibilities: PossibilitiesRow;
  private readonly holdingLists:  HoldingLists;
  private readonly zoomControls:  ZoomControls;
  private readonly pointer = new PointerTarget({
    onNode:    (nodeId) => this.hoverNode(nodeId),
    onArrival: (ideaId) => this.hoverPossibility(ideaId),
    onRow:     (ideaId) => this.hoverRow(ideaId),
  });

  private readonly recentChanges = new RecentChanges(() => this.renderInteraction());

  private readonly findBox = new FindBox({
    matchesOf: (query) => this.matchesOf(query),
    onSearch:  () => this.renderDecorations(),
    onChoose:  (nodeId) => {
      if (nodeId) this.interaction.selectedNodeIds = [nodeId];
      this.renderInteraction();
    },
    onClose: () => this.renderInteraction(),
  });

  constructor(private readonly options: ExploreViewOptions) {
    const { container } = options;
    const corner = partOf(container, '#graph-corner');
    const legendElement = legend();
    this.emptyState = partOf(container, '#empty-state');

    this.graph = new GraphView({
      area:              partOf(container, '#graph-area'),
      openDetail:        options.openDetail,
      onClickNode:       (nodeId, event) => this.clickNode(nodeId, event.shiftKey),
      onClickBackground: () => this.clearSelection(),
      onFoldCluster:     (clusterId) => this.fold(clusterId, true),
      onMoved:           () => this.overlays.position(),
      onViewChange:      (followsFit) => this.zoomControls.showFit(followsFit),
      onZoomFold:        () => this.takeZoomFold(),
    });
    this.overlays = new OverlayLayer({
      layer:   partOf(container, '#overlay-layer'),
      lasting: this.findBox.element,
      boxOf:   (nodeId) => this.graph.boxOf(nodeId),
    });
    this.possibilities = new PossibilitiesRow({
      container: partOf(container, '#arrival-strip'),
      onPullIn:  (idea) => this.pullIn(idea),
      onRank:    (ideaIds) => this.request(IdeaRequestUtil.rankPossibilities(ideaIds)),
    });
    this.holdingLists = new HoldingLists({
      container:       partOf(container, '#holding-panel'),
      content:         () => this.board && { board: this.board, hoveredRowId: this.interaction.hoveredRowId, freshIdeaIds: this.recentChanges.freshIdeaIds(), risenPlaces: this.recentChanges.risenPlaces() },
      researchSection: options.researchSection,
      onToggle:        () => this.renderInteraction(),
      onRestore:       (idea) => this.restore(idea),
    });
    this.zoomControls = new ZoomControls({
      onZoomIn:  () => this.graph.zoomBy(ZOOM_STEP),
      onZoomOut: () => this.graph.zoomBy(1 / ZOOM_STEP),
      onFit:     () => this.graph.fitToView(),
      onLegend:  () => {
        legendElement.hidden = !legendElement.hidden;

        return !legendElement.hidden;
      },
    });
    corner.prepend(this.zoomControls.element);
    corner.append(legendElement);
  }

  receive(board: Board): void {
    if (this.board) this.recentChanges.note(this.board, board);
    this.board = board;
    this.letGoOfWhatLeft(board);

    if (board.phase !== 'explore' && this.findBox.isOpen()) this.findBox.close();
    this.render();

    // The graph has no size while another phase is on screen, so it is fitted once the browser has laid it out.
    if (this.shownPhase !== board.phase) requestAnimationFrame(() => this.graph.fitToView());
    this.shownPhase = board.phase;
  }

  render(): void {
    if (!this.board) return;
    this.emptyState.hidden = this.board.ideas.some((idea) => idea.place === 'board');
    this.graph.update(this.board);
    this.findBox.refresh();
    this.renderInteraction();
  }

  settleView(): void {
    this.graph.settleView();
  }

  handleKey(event: KeyboardEvent): void {
    const { hoveredNodeId, hoveredArrivalId, hoveredRowId, selectedNodeIds, pendingCut } = this.interaction;

    const command = exploreCommandFor(event.key, {
      isAskingAboutCut: pendingCut !== null,
      buttonHasFocus:   event.target instanceof Element && event.target.closest('button, a[href], summary') !== null,
      hoveredNodeId,
      hoveredIdea:      this.ideaById(hoveredNodeId),
      hoveredArrival:   this.ideaById(hoveredArrivalId),
      hoveredRow:       this.ideaById(hoveredRowId),
      selectedNodeIds,
    });

    if (!command) return;
    event.preventDefault();
    this.perform(command);
  }

  /** One step back: the question about a cut, then finding, then the selection. */
  backOut(): void {
    if (this.interaction.pendingCut) this.cancelCut();
    else if (this.findBox.isOpen()) this.findBox.close();
    else this.clearSelection();
  }

  // ——— Rendering ———

  private takeZoomFold(): void {
    if (!this.board) return;
    this.letGoOfWhatLeft(this.board);
    this.findBox.refresh();
    this.renderInteraction();
  }

  private letGoOfWhatLeft(board: Board): void {
    this.interaction = interactionOn(board, this.interaction, (idea) => this.graph.nodeIdOfIdea(idea, board));
  }

  private renderInteraction(): void {
    this.renderDecorations();
    this.renderOverlays();

    if (this.board) this.possibilities.render(this.board, this.interaction.hoveredArrivalId);
    this.holdingLists.render();
    this.pointer.refresh();
  }

  private renderDecorations(): void {
    const { board, interaction } = this;

    if (!board) return;

    const { classesByNode, affectedNodeIds } = nodeDecorations({
      board,
      interaction,
      freshIdeaIds:   this.recentChanges.freshIdeaIds(),
      found:          this.findBox.found(),
      visibleNodeIds: this.graph.visibleNodeIds(),
      nodeIdOf:       (ideaId) => {
        const idea = this.ideaById(ideaId);

        return idea ? this.graph.nodeIdOfIdea(idea, board) : null;
      },
    });

    this.graph.setAffectedEdges(interaction.pendingCut?.ideaId ?? null, affectedNodeIds);
    this.graph.showGhost(this.ideaById(interaction.hoveredRowId) ?? null);
    this.graph.setNodeClasses(classesByNode);
  }

  private renderOverlays(): void {
    this.overlays.redraw(() => this.addOverlays());
  }

  private addOverlays(): void {
    if (!this.board) return;
    const { hoveredNodeId, pendingCut, isRenaming } = this.interaction;

    if (pendingCut) this.addCutNotice();
    else if (hoveredNodeId && !isRenaming) this.addHoverOverlay(hoveredNodeId);
    const [keep, absorb] = this.selectedIdeas();

    if (keep && absorb) this.overlays.add(mergeButton(keep, absorb, () => this.merge(keep, absorb)));
  }

  private addCutNotice(): void {
    const { board } = this;
    const { pendingCut } = this.interaction;
    const idea = this.ideaById(pendingCut?.ideaId ?? null);

    if (!board || !pendingCut || !idea) return;
    this.overlays.addAt(this.graph.nodeIdOfIdea(idea, board) ?? idea.id, 'popover', cutNotice({
      idea,
      to:         pendingCut.to,
      dependents: pendingCut.dependentIds.flatMap((ideaId) => this.ideaById(ideaId) ?? []),
      onKeep:     () => this.cancelCut(),
      onCut:      () => this.confirmCut(),
    }));
  }

  private addHoverOverlay(nodeId: string): void {
    const idea = this.ideaById(nodeId);

    if (idea?.proposedCutReason) this.overlays.addAt(nodeId, 'popover', proposedCutPopover(idea.proposedCutReason, (accepts) => this.request(IdeaRequestUtil.answerProposedCut(idea, accepts))));
    else if (idea) this.overlays.addAt(nodeId, 'hint', keyHint(['D', 'A', 'X']));
    else if (NodeIdUtil.researchIdIn(nodeId) === null) this.overlays.addAt(nodeId, 'hint', keyHint(['F']));
  }

  // ——— Pointing and selecting ———

  private hoverNode(nodeId: string | null): void {
    if (this.interaction.hoveredNodeId === nodeId) return;
    this.interaction.hoveredNodeId = nodeId;
    this.renderDecorations();
    this.renderOverlays();
    this.pointer.refresh();
  }

  private hoverPossibility(ideaId: string | null): void {
    if (this.interaction.hoveredArrivalId === ideaId) return;
    this.interaction.hoveredArrivalId = ideaId;
    this.possibilities.showHovered(ideaId);
  }

  private hoverRow(ideaId: string | null): void {
    if (this.interaction.hoveredRowId === ideaId) return;
    this.interaction.hoveredRowId = ideaId;
    this.renderDecorations();
    this.holdingLists.showHovered(ideaId);
  }

  private clickNode(nodeId: string, isAdding: boolean): void {
    const researchId = NodeIdUtil.researchIdIn(nodeId);
    const clusterId = NodeIdUtil.clusterIdIn(nodeId);

    if (researchId !== null) return this.options.showResearch(researchId);

    if (clusterId !== null) return this.fold(clusterId, false);
    const showsDetail = this.options.openDetail()?.ideaId === nodeId;
    this.interaction.selectedNodeIds = selectionAfterClick(this.interaction.selectedNodeIds, nodeId, { isAdding, showsDetail });

    const [selectedId] = this.interaction.selectedNodeIds;

    if (!isAdding && selectedId) {
      this.options.showDetail(selectedId, this.graph.spanInWindow(selectedId));
      this.graph.settleView();
    } else if (!isAdding) {
      this.options.closeDetail();
    }

    this.renderInteraction();
  }

  private clearSelection(): void {
    if (this.interaction.selectedNodeIds.length === 0) return;
    this.interaction.selectedNodeIds = [];
    this.renderInteraction();
  }

  private matchesOf(query: string): string[] {
    const { board } = this;

    return board ? matchingNodeIds(query, board, (idea) => this.graph.nodeIdOfIdea(idea, board)) : [];
  }

  // ——— Changing ideas ———

  private perform(command: ExploreCommand): void {
    switch (command.kind) {
      case 'confirmCut': return this.confirmCut();
      case 'undo': return this.options.undo();
      case 'zoomIn': return this.graph.zoomBy(ZOOM_STEP);
      case 'zoomOut': return this.graph.zoomBy(1 / ZOOM_STEP);
      case 'fitToView': return this.graph.fitToView();
      case 'toggleLists': return this.holdingLists.toggle();
      case 'restore': return this.restore(command.idea);
      case 'pullIn': return this.pullIn(command.idea);
      case 'move': return this.move(command.idea, command.to);
      case 'cut': return this.cut(command.idea, command.to);
      case 'answerProposedCut': return this.request(IdeaRequestUtil.answerProposedCut(command.idea, command.accepts));
      case 'remove': return this.remove(command.idea);
      case 'togglePin': return this.request(IdeaRequestUtil.togglePin(command.idea));
      case 'rename': return this.rename(command.idea);
      case 'fold': return this.fold(command.clusterId, command.folded);
      case 'merge': return this.mergeNodes(command.nodeIds);
      case 'find': return this.findBox.open(command.firstCharacter);
    }
  }

  private request({ actions, message }: BoardRequest): void {
    this.options.act(actions, message);
  }

  /** A cluster can be folded on the board, by zoom alone, or by both. */
  private fold(clusterId: string, folded: boolean): void {
    const cluster = this.board?.clusters.find(({ id }) => id === clusterId);

    if (!cluster) return;

    if (!folded) this.graph.zoomToCluster(clusterId);
    const request = IdeaRequestUtil.fold(cluster, folded);

    if (request) this.request(request);
  }

  /** Asks first when other ideas on the board build on this one. */
  private cut(idea: Idea, to: HoldingPlace): void {
    this.interaction.pendingCut = this.board && pendingCutOf(idea, to, this.board);

    if (!this.interaction.pendingCut) return this.move(idea, to);

    // A button clicked earlier, such as a tab, would otherwise take the Enter that answers this question.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.renderInteraction();
  }

  private confirmCut(): void {
    const { pendingCut } = this.interaction;

    if (!pendingCut) return;
    const idea = this.ideaById(pendingCut.ideaId);
    this.interaction.pendingCut = null;
    this.interaction.hoveredNodeId = null;

    if (idea) this.move(idea, pendingCut.to);
    else this.renderInteraction();
  }

  private cancelCut(): void {
    this.interaction.pendingCut = null;
    this.renderInteraction();
  }

  private move(idea: Idea, to: HoldingPlace): void {
    this.letGoOf(idea);
    this.request(IdeaRequestUtil.move(idea, to));
  }

  private remove(idea: Idea): void {
    this.letGoOf(idea);
    this.interaction.selectedNodeIds = this.interaction.selectedNodeIds.filter((nodeId) => nodeId !== idea.id);
    this.request(IdeaRequestUtil.remove(idea));
  }

  private pullIn(idea: Idea): void {
    this.interaction.hoveredArrivalId = null;
    this.request(IdeaRequestUtil.pullIn(idea));
  }

  private restore(idea: Idea): void {
    this.interaction.hoveredRowId = null;
    this.request(IdeaRequestUtil.restore(idea));
  }

  private rename(idea: Idea): void {
    this.interaction.isRenaming = true;
    this.renderOverlays();
    this.graph.startRename(
      idea.id,
      (label) => {
        this.interaction.isRenaming = false;

        if (label === idea.label) this.options.rerenderPage();
        else this.request(IdeaRequestUtil.rename(idea, label));
      },
      () => {
        this.interaction.isRenaming = false;
        this.options.rerenderPage();
      },
    );
  }

  private mergeNodes(nodeIds: string[]): void {
    const [keep, absorb] = nodeIds.flatMap((nodeId) => this.ideaById(nodeId) ?? []);

    if (keep && absorb) this.merge(keep, absorb);
  }

  private merge(keep: Idea, absorb: Idea): void {
    this.interaction.selectedNodeIds = [keep.id];
    this.request(IdeaRequestUtil.merge(keep, absorb));
  }

  private letGoOf(idea: Idea): void {
    if (this.interaction.hoveredNodeId === idea.id) this.interaction.hoveredNodeId = null;
  }

  // ——— Lookups ———

  /** The id of a balloon for a folded cluster or research names no idea. */
  private ideaById(id: string | null): Idea | undefined {
    return id === null ? undefined : this.board?.ideas.find((idea) => idea.id === id);
  }

  private selectedIdeas(): Idea[] {
    return this.interaction.selectedNodeIds.flatMap((nodeId) => this.ideaById(nodeId) ?? []);
  }
}
