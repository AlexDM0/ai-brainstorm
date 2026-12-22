import type { Board, Idea, Link, LinkKind } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';

const KIND_IN_ID: Record<LinkKind, string> = { buildsOn: 'builds-on', pullsAgainst: 'pulls-against', alternativeTo: 'alternative-to' };

/** Two ideas hold at most one link, so a new one takes the place of the one there was, whatever its direction. */
export function addLink(transaction: BoardTransaction, from: Idea, to: Idea, kind: LinkKind): void {
  if (from.id === to.id) throw new BoardActionError(`"${from.label}" cannot link to itself`);
  const existing = linkBetween(transaction.board, from.id, to.id);

  if (existing) removeLink(transaction, existing.id);

  const link: Link = { id: `${from.id}--${KIND_IN_ID[kind]}--${to.id}`, kind, from: from.id, to: to.id, revision: 0 };
  transaction.touch('link', link.id);
  transaction.board.links.push(link);
}

export function linkBetween(board: Board, firstId: string, secondId: string): Link | undefined {
  return board.links.find((link) => (link.from === firstId && link.to === secondId) || (link.from === secondId && link.to === firstId));
}

export function removeLink(transaction: BoardTransaction, linkId: string): void {
  transaction.touch('link', linkId);
  transaction.board.links = transaction.board.links.filter((link) => link.id !== linkId);
}
