import { type Action, type Idea, placeTitles } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { requireText } from '../transaction/RequireText.ts';
import { LabelUtil } from '../transaction/utils/LabelUtil.ts';
import { ensureCluster } from './EnsureCluster.ts';
import { addLink, linkBetween, removeLink } from './IdeaLinks.ts';
import { takenIdentifiers } from './TakenIdentifiers.ts';
import { IdentifierUtil } from './utils/IdentifierUtil.ts';
import { PossibilityUtil } from './utils/PossibilityUtil.ts';

export type IdeaAction = Extract<Action, { type: 'addIdea' | 'describeIdea' | 'pin' | 'rename' | 'merge' | 'removeIdea' }>;

export function applyIdeaAction(transaction: BoardTransaction, action: IdeaAction): void {
  const { board, summaries } = transaction;

  switch (action.type) {
    case 'addIdea': {
      const label = requireText(action.label, 'label');
      const duplicate = board.ideas.find((idea) => LabelUtil.isSameLabel(idea.label, label));

      if (duplicate) {
        throw new BoardActionError(`"${label}" already exists (id ${duplicate.id}, ${placeTitles[duplicate.place].toLowerCase()})`);
      }

      const author = action.author ?? transaction.actor;
      const place = action.place ?? 'board';
      const targetPlace = place === 'possible' ? 'arrived' : place;

      if (targetPlace !== 'board' && targetPlace !== 'arrived') throw new BoardActionError('A new idea goes to "board" or "possible"');

      if (targetPlace === 'arrived') PossibilityUtil.requireRoom(board);

      const idea: Idea = {
        id:                IdentifierUtil.freeIdentifier(IdentifierUtil.slugOf(label), takenIdentifiers(transaction, 'idea')),
        label,
        author,
        place:             targetPlace,
        pinned:            false,
        clusterId:         null,
        proposedCutReason: null,
        cutObjection:      null,
        previousLabel:     null,
        rank:              targetPlace === 'arrived' ? PossibilityUtil.nextRank(board) : undefined,
        source:            action.source?.trim() || undefined,
        reason:            action.reason?.trim() || undefined,
        revision:          0,
      };

      transaction.touch('idea', idea.id);
      board.ideas.push(idea);
      const relations: string[] = [];

      for (const reference of action.buildsOn ?? []) {
        const target = transaction.idea(reference);
        addLink(transaction, idea, target, 'buildsOn');
        relations.push(`builds on "${target.label}"`);
      }

      for (const reference of action.pullsAgainst ?? []) {
        const target = transaction.idea(reference);
        addLink(transaction, idea, target, 'pullsAgainst');
        relations.push(`pulls against "${target.label}"`);
      }

      if (action.cluster?.trim()) idea.clusterId = ensureCluster(transaction, action.cluster).id;
      const where = targetPlace === 'arrived' ? ' to the possibilities' : '';
      summaries.push(`added "${label}" (${author})${where}${relations.length ? `, ${relations.join(', ')}` : ''}`);

      return;
    }

    case 'describeIdea': {
      const idea = transaction.touchedIdea(action.idea);

      if (action.source !== undefined) idea.source = action.source.trim() || undefined;

      if (action.reason !== undefined) idea.reason = action.reason.trim() || undefined;
      summaries.push(`described "${idea.label}"`);

      return;
    }

    case 'pin': {
      const idea = transaction.touchedIdea(action.idea);
      idea.pinned = Boolean(action.pinned);
      summaries.push(`${idea.pinned ? 'pinned' : 'unpinned'} "${idea.label}" as central`);

      return;
    }

    case 'rename': {
      const idea = transaction.touchedIdea(action.idea);
      const label = requireText(action.label, 'label');
      const clash = board.ideas.find((other) => other.id !== idea.id && LabelUtil.isSameLabel(other.label, label));

      if (clash) throw new BoardActionError(`"${label}" already exists (id ${clash.id}); merge instead`);
      summaries.push(`renamed "${idea.label}" to "${label}"`);
      idea.previousLabel = idea.label;
      idea.label = label;

      return;
    }

    case 'merge': {
      const keep = transaction.touchedIdea(action.keep);
      const absorb = transaction.touchedIdea(action.absorb);

      if (keep.id === absorb.id) throw new BoardActionError('An idea cannot merge into itself');

      for (const link of board.links.filter((candidate) => candidate.from === absorb.id || candidate.to === absorb.id)) {
        removeLink(transaction, link.id);
        const otherId = link.from === absorb.id ? link.to : link.from;

        if (otherId === keep.id || linkBetween(board, keep.id, otherId)) continue;
        const other = transaction.idea(otherId);

        if (link.from === absorb.id) addLink(transaction, keep, other, link.kind);
        else addLink(transaction, other, keep, link.kind);
      }

      keep.pinned = keep.pinned || absorb.pinned;
      keep.clusterId = keep.clusterId ?? absorb.clusterId;
      board.ideas = board.ideas.filter((idea) => idea.id !== absorb.id);
      board.mergedIdeas = [...(board.mergedIdeas ?? []), { id: absorb.id, keptId: keep.id }];
      summaries.push(`merged "${absorb.label}" into "${keep.label}"`);

      return;
    }

    case 'removeIdea': {
      const idea = transaction.touchedIdea(action.idea);

      for (const link of board.links.filter((candidate) => candidate.from === idea.id || candidate.to === idea.id)) {
        removeLink(transaction, link.id);
      }

      board.ideas = board.ideas.filter((candidate) => candidate.id !== idea.id);
      summaries.push(`removed "${idea.label}" entirely`);

      return;
    }
  }
}
