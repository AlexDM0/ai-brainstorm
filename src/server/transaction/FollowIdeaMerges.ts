import type { Board, Decision, Research } from '../../shared/board.ts';

/**
 * Gives research and decisions the kept idea in place of one that was merged into it, and gives the merged one back once an
 * undo puts it on the board again. Both are told apart by comparing with the board before the transaction.
 */
export function followIdeaMerges(before: Board, board: Board): void {
  if (!board.mergedIdeas) return;
  board.mergedIdeas = board.mergedIdeas.filter(({ id }) => !isOnBoard(board, id));

  for (const research of board.research) {
    const ideaIds = namesOnBoard(before, board, research, research.ideaIds);

    if (Bun.deepEquals(ideaIds, research.ideaIds)) continue;
    research.ideaIds = ideaIds;
    research.revision = board.revision;
  }

  for (const decision of board.decisions) {
    const ideaIds = namesOnBoard(before, board, decision, decision.sourceIdeaIds);

    if (Bun.deepEquals(ideaIds, decision.sourceIdeaIds)) continue;
    decision.sourceIdeaIds = ideaIds;
    decision.revision = board.revision;
  }
}

/** Also remembers the names from before the merges, for as long as they differ from the names on the board. */
function namesOnBoard(before: Board, board: Board, { id }: Research | Decision, currentIds: string[]): string[] {
  const rememberedIds = board.namesBeforeMerges?.find((names) => names.id === id)?.ideaIds ?? [];
  const stillNamedIds = rememberedIds.filter((ideaId) => currentIds.includes(keptIdOf(before, ideaId)));
  const explainedIds = new Set(stillNamedIds.map((ideaId) => keptIdOf(before, ideaId)));
  const originalIds = [...stillNamedIds, ...currentIds.filter((ideaId) => !explainedIds.has(ideaId))];
  const keptIds = originalIds.map((ideaId) => keptIdOf(board, ideaId));

  // A list that no merge changes stays as it is, also when a file from elsewhere names an idea twice.
  if (Bun.deepEquals(keptIds, originalIds)) {
    board.namesBeforeMerges = board.namesBeforeMerges?.filter((names) => names.id !== id);

    return originalIds;
  }

  board.namesBeforeMerges = [...(board.namesBeforeMerges ?? []).filter((names) => names.id !== id), { id, ideaIds: originalIds }];

  return [...new Set(keptIds)];
}

/** The kept idea can be merged away in its turn. */
function keptIdOf(board: Board, ideaId: string): string {
  const merge = isOnBoard(board, ideaId) ? undefined : board.mergedIdeas?.find(({ id }) => id === ideaId);

  return merge ? keptIdOf(board, merge.keptId) : ideaId;
}

function isOnBoard(board: Board, ideaId: string): boolean {
  return board.ideas.some(({ id }) => id === ideaId);
}
