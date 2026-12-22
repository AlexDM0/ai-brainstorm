import type { Board, ChangesSince } from '../../shared/board.ts';

/** What a reader that saw the board at a revision has not seen yet. */
export function changesSince(board: Board, since: number): ChangesSince {
  return {
    revision:  board.revision,
    since,
    history:   board.history.filter((entry) => entry.revision > since),
    ideas:     board.ideas.filter((idea) => idea.revision > since),
    links:     board.links.filter((link) => link.revision > since),
    clusters:  board.clusters.filter((cluster) => cluster.revision > since),
    decisions: board.decisions.filter((decision) => decision.revision > since),
    sketches:  board.sketches.filter((sketch) => sketch.revision > since),
    research:  board.research.filter((item) => item.revision > since),
    phase:     board.phase,
    plan:      board.plan && board.plan.revision > since ? board.plan : null,
    ending:    board.ending,
    removals:  board.removals.filter((removal) => removal.revision > since),
  };
}
