import type { BoardTransaction } from '../transaction/BoardTransaction.ts';

/** The ids that a new idea or cluster cannot get: a removed one can still be named, and an undo can bring it back. */
export function takenIdentifiers(transaction: BoardTransaction, kind: 'idea' | 'cluster'): string[] {
  const { board } = transaction;
  const present = kind === 'idea' ? board.ideas : board.clusters;
  const removed = board.removals.filter((removal) => removal.kind === kind);

  return [
    ...[...present, ...removed].map(({ id }) => id),
    ...(board.forgottenIds ?? []),
    // What this same request removed is not among the removals yet.
    ...transaction.touchedIds(kind),
    // A board from before the forgotten ids were kept can still name one.
    ...board.research.flatMap(({ ideaIds }) => ideaIds),
    ...board.decisions.flatMap(({ sourceIdeaIds }) => sourceIdeaIds),
  ];
}
