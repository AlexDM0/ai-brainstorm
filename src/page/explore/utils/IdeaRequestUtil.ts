import type { Action, Cluster, HoldingPlace, Idea } from '../../../shared/board.ts';

/** What to ask of the board, and what to tell User once it is done. */
export interface BoardRequest {
  actions:  Action[];
  message?: string;
}

const MOVED_MESSAGES: Record<HoldingPlace, string> = { outOfScope: 'is out of scope', parked: 'is parked' };

function move(idea: Idea, to: HoldingPlace): BoardRequest {
  return { actions: [{ type: 'move', idea: idea.id, to }], message: `${idea.label} ${MOVED_MESSAGES[to]}` };
}

function pullIn(idea: Idea): BoardRequest {
  return { actions: [{ type: 'move', idea: idea.id, to: 'board' }], message: `${idea.label} is pulled in` };
}

function restore(idea: Idea): BoardRequest {
  return { actions: [{ type: 'move', idea: idea.id, to: 'board' }], message: `${idea.label} is back on the board` };
}

/** Takes an idea off the board altogether, with its links: not parked, not out of scope. Undo brings it back. */
function remove(idea: Idea): BoardRequest {
  return { actions: [{ type: 'removeIdea', idea: idea.id }], message: `${idea.label} deleted` };
}

function togglePin(idea: Idea): BoardRequest {
  return {
    actions: [{ type: 'pin', idea: idea.id, pinned: !idea.pinned }],
    message: idea.pinned ? `${idea.label} is no longer pinned` : `${idea.label} is pinned as central`,
  };
}

function answerProposedCut(idea: Idea, accept: boolean): BoardRequest {
  return { actions: [{ type: 'answerProposedCut', idea: idea.id, accept }], message: accept ? `${idea.label} is out of scope` : `${idea.label} stays` };
}

function rename(idea: Idea, label: string): BoardRequest {
  return { actions: [{ type: 'rename', idea: idea.id, label }], message: `Renamed to ${label}` };
}

function merge(keep: Idea, absorb: Idea): BoardRequest {
  return { actions: [{ type: 'merge', keep: keep.id, absorb: absorb.id }], message: `${absorb.label} merged into ${keep.label}` };
}

/** Null when the cluster is that way already: a request that changes nothing would still take an undo step. */
function fold(cluster: Cluster, folded: boolean): BoardRequest | null {
  return cluster.folded === folded ? null : { actions: [{ type: 'foldCluster', cluster: cluster.id, folded }] };
}

function rankPossibilities(ideaIds: string[]): BoardRequest {
  return { actions: [{ type: 'rankPossibilities', ideas: ideaIds }] };
}

/** What User does to an idea on the Explore page, as a request to the board. */
export const IdeaRequestUtil = { move, pullIn, restore, remove, togglePin, answerProposedCut, rename, merge, fold, rankPossibilities } as const;
