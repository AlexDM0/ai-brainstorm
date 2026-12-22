import type { Action, LinkKind } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { addLink, linkBetween, removeLink } from './IdeaLinks.ts';

const LINK_KINDS: LinkKind[] = ['buildsOn', 'pullsAgainst', 'alternativeTo'];
const LINK_WORDS: Record<LinkKind, string> = { buildsOn: 'builds on', pullsAgainst: 'pulls against', alternativeTo: 'is an alternative to' };

export type LinkAction = Extract<Action, { type: 'link' | 'unlink' }>;

export function applyLinkAction(transaction: BoardTransaction, action: LinkAction): void {
  const { board, summaries } = transaction;

  switch (action.type) {
    case 'link': {
      const from = transaction.idea(action.from);
      const to = transaction.idea(action.to);
      const kind = action.kind ?? 'buildsOn';

      if (!LINK_KINDS.includes(kind)) throw new BoardActionError(`Unknown link kind "${kind}"`);
      addLink(transaction, from, to, kind);
      summaries.push(`linked "${from.label}" ${LINK_WORDS[kind]} "${to.label}"`);

      return;
    }

    case 'unlink': {
      const from = transaction.idea(action.from);
      const to = transaction.idea(action.to);
      const link = linkBetween(board, from.id, to.id);

      if (!link) throw new BoardActionError(`"${from.label}" and "${to.label}" are not linked`);
      removeLink(transaction, link.id);
      summaries.push(`unlinked "${from.label}" and "${to.label}"`);

      return;
    }
  }
}
