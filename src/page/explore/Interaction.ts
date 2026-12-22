import type { Board, HoldingPlace, Idea } from '../../shared/board.ts';
import { finishedResearchOn } from './GraphContent.ts';
import { NodeIdUtil } from './utils/NodeIdUtil.ts';

const MERGE_SIZE = 2;

/** An idea User wants off the graph while others build on it, so the page asks first. */
export interface PendingCut {
  ideaId:       string;
  to:           HoldingPlace;
  dependentIds: string[];
}

/** What User is pointing at, has selected or is being asked. It says nothing that the board should know. */
export interface Interaction {
  hoveredNodeId:    string | null;
  hoveredArrivalId: string | null;
  hoveredRowId:     string | null;
  /** In the order of selecting: a merge keeps the first. */
  selectedNodeIds:  string[];
  pendingCut:       PendingCut | null;
  isRenaming:       boolean;
}

export function untouchedInteraction(): Interaction {
  return { hoveredNodeId: null, hoveredArrivalId: null, hoveredRowId: null, selectedNodeIds: [], pendingCut: null, isRenaming: false };
}

interface BalloonClick {
  /** With Shift held. */
  isAdding:    boolean;
  /** The details of the clicked idea are open. */
  showsDetail: boolean;
}

/** A click selects one, or lets go of it while its details show; with Shift held it adds one, up to the two that a merge needs. */
export function selectionAfterClick(selectedNodeIds: string[], nodeId: string, { isAdding, showsDetail }: BalloonClick): string[] {
  if (!isAdding) return showsDetail && selectedNodeIds.length === 1 && selectedNodeIds[0] === nodeId ? [] : [nodeId];

  if (selectedNodeIds.includes(nodeId)) return selectedNodeIds.filter((selected) => selected !== nodeId);

  return [...selectedNodeIds, nodeId].slice(-MERGE_SIZE);
}

export function pendingCutOf(idea: Idea, to: HoldingPlace, board: Board): PendingCut | null {
  const dependentIds = dependentIdsOf(idea.id, board);

  return dependentIds.length > 0 ? { ideaId: idea.id, to, dependentIds } : null;
}

function dependentIdsOf(ideaId: string, board: Board): string[] {
  const onBoard = new Set(board.ideas.flatMap(({ id, place }) => (place === 'board' ? [id] : [])));

  return board.links.flatMap((link) => (link.kind === 'buildsOn' && link.to === ideaId && onBoard.has(link.from) ? [link.from] : []));
}

/** Lets go of what a new board no longer has in the place where User was pointing at it, and asks about a cut as it is now. */
export function interactionOn(board: Board, interaction: Interaction, nodeIdOf: (idea: Idea) => string | null): Interaction {
  const placeOf = new Map(board.ideas.map((idea) => [idea.id, idea.place]));
  const nodeIds = new Set([...board.ideas.map(nodeIdOf), ...finishedResearchOn(board).map(({ id }) => NodeIdUtil.ofResearch(id))]);
  const { hoveredNodeId, hoveredArrivalId, hoveredRowId, selectedNodeIds, pendingCut } = interaction;
  const rowPlace = placeOf.get(hoveredRowId ?? '');

  return {
    ...interaction,
    hoveredNodeId:    nodeIds.has(hoveredNodeId) ? hoveredNodeId : null,
    hoveredArrivalId: placeOf.get(hoveredArrivalId ?? '') === 'arrived' ? hoveredArrivalId : null,
    hoveredRowId:     rowPlace === 'outOfScope' || rowPlace === 'parked' ? hoveredRowId : null,
    selectedNodeIds:  selectedNodeIds.filter((nodeId) => placeOf.get(nodeId) === 'board'),
    pendingCut:       pendingCut && placeOf.get(pendingCut.ideaId) === 'board' ? { ...pendingCut, dependentIds: dependentIdsOf(pendingCut.ideaId, board) } : null,
  };
}
