import { type Board, type Cluster, type Idea, type Link, type LinkKind, type Research, emptyBoard } from '../../../shared/board.ts';

/** Boards for the specs, with only what a spec names; everything else is as on a new board. */

export function exampleIdea(id: string, fields: Partial<Idea> = {}): Idea {
  return { id, label: id, author: 'owner', place: 'board', pinned: false, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 1, ...fields };
}

export function exampleLink(from: string, kind: LinkKind, to: string): Link {
  return { id: `${from}-${kind}-${to}`, kind, from, to, revision: 1 };
}

export function exampleCluster(id: string, folded: boolean): Cluster {
  return { id, label: id, folded, revision: 1 };
}

export function exampleResearch(id: string, fields: Partial<Research> = {}): Research {
  return { id, question: 'What do others measure?', state: 'done', askedBy: 'owner', summary: '', body: '', sources: [], ideaIds: [], decisionIds: [], revision: 1, ...fields };
}

export function exampleBoard(fields: Partial<Board>): Board {
  return { ...emptyBoard('Example topic'), ...fields };
}
