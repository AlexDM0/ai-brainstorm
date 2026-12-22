import type { Board, HoldingPlace, Idea } from '../../shared/board.ts';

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

/** A click selects one or lets go of it; with Shift held it adds one, up to the two that a merge needs. */
export function selectionAfterClick(selectedNodeIds: string[], nodeId: string, isAdding: boolean): string[] {
  if (!isAdding) return selectedNodeIds.length === 1 && selectedNodeIds[0] === nodeId ? [] : [nodeId];

  if (selectedNodeIds.includes(nodeId)) return selectedNodeIds.filter((selected) => selected !== nodeId);

  return [...selectedNodeIds, nodeId].slice(-MERGE_SIZE);
}

export function pendingCutOf(idea: Idea, to: HoldingPlace, board: Board): PendingCut | null {
  const onBoard = new Set(board.ideas.flatMap(({ id, place }) => (place === 'board' ? [id] : [])));
  const dependentIds = board.links.flatMap((link) => (link.kind === 'buildsOn' && link.to === idea.id && onBoard.has(link.from) ? [link.from] : []));

  return dependentIds.length > 0 ? { ideaId: idea.id, to, dependentIds } : null;
}

/** Lets go of what a new board no longer has in the place where User was pointing at it. */
export function interactionOn(board: Board, interaction: Interaction, nodeIdOf: (idea: Idea) => string | null): Interaction {
  const placeOf = new Map(board.ideas.map((idea) => [idea.id, idea.place]));
  const nodeIds = new Set(board.ideas.map(nodeIdOf));
  const { hoveredNodeId, hoveredArrivalId, hoveredRowId, selectedNodeIds, pendingCut } = interaction;
  const rowPlace = placeOf.get(hoveredRowId ?? '');

  return {
    ...interaction,
    hoveredNodeId:    nodeIds.has(hoveredNodeId) ? hoveredNodeId : null,
    hoveredArrivalId: placeOf.get(hoveredArrivalId ?? '') === 'arrived' ? hoveredArrivalId : null,
    hoveredRowId:     rowPlace === 'outOfScope' || rowPlace === 'parked' ? hoveredRowId : null,
    selectedNodeIds:  selectedNodeIds.filter((nodeId) => placeOf.get(nodeId) === 'board'),
    pendingCut:       placeOf.get(pendingCut?.ideaId ?? '') === 'board' ? pendingCut : null,
  };
}
