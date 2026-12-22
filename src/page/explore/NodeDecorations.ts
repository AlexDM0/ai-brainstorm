import type { Board } from '../../shared/board.ts';
import { focusedDecision } from '../FocusedDecision.ts';
import type { Interaction } from './Interaction.ts';

export interface DecorationSource {
  board:          Board;
  interaction:    Interaction;
  freshIdeaIds:   string[];
  /** The balloons found, while User is searching for something. */
  found:          { matches: string[]; matchIndex: number } | null;
  visibleNodeIds: string[];
  nodeIdOf(ideaId: string): string | null;
}

export interface NodeDecorations {
  classesByNode:   Map<string, string[]>;
  affectedNodeIds: Set<string>;
}

/** Which balloons stand out, and as what. */
export function nodeDecorations({ board, interaction, freshIdeaIds, found, visibleNodeIds, nodeIdOf }: DecorationSource): NodeDecorations {
  const { hoveredNodeId, hoveredRowId, selectedNodeIds, pendingCut } = interaction;
  const classesByNode = new Map<string, string[]>();
  const nodeIdsOf = (ideaIds: string[]) => ideaIds.flatMap((ideaId) => nodeIdOf(ideaId) ?? []);

  const mark = (className: string, nodeIds: Iterable<string>) => {
    for (const nodeId of nodeIds) classesByNode.set(nodeId, [...(classesByNode.get(nodeId) ?? []), className]);
  };

  const affectedNodeIds = new Set(nodeIdsOf(pendingCut?.dependentIds ?? []));

  mark('fresh', nodeIdsOf(freshIdeaIds));

  if (hoveredNodeId && !pendingCut) mark('hovered', [hoveredNodeId]);
  mark('selected', selectedNodeIds);

  if (pendingCut) mark('cutting', [pendingCut.ideaId]);
  mark('affected', affectedNodeIds);

  if (found) {
    const current = found.matches[found.matchIndex];

    mark('quiet', visibleNodeIds.filter((nodeId) => nodeId === current || !found.matches.includes(nodeId)));

    if (current) mark('found', [current]);
  }

  if (hoveredRowId) mark('highlighted', nodeIdsOf(neighbourIdsOf(hoveredRowId, board)));

  if (board.phase === 'decide') mark('highlighted', nodeIdsOf(focusedDecision(board)?.sourceIdeaIds ?? []));

  return { classesByNode, affectedNodeIds };
}

function neighbourIdsOf(ideaId: string, board: Board): string[] {
  return board.links.flatMap(({ from, to }) => {
    if (from === ideaId) return [to];

    return to === ideaId ? [from] : [];
  });
}
