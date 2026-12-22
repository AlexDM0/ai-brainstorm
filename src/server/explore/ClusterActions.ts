import type { Action, Cluster, Reference } from '../../shared/board.ts';
import { BoardActionError } from '../transaction/BoardActionError.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { requireText } from '../transaction/RequireText.ts';
import { LabelUtil } from '../transaction/utils/LabelUtil.ts';
import { ensureCluster } from './EnsureCluster.ts';

export type ClusterAction = Extract<Action, { type: 'cluster' | 'foldCluster' | 'removeCluster' }>;

export function applyClusterAction(transaction: BoardTransaction, action: ClusterAction): void {
  const { board, summaries } = transaction;

  switch (action.type) {
    case 'cluster': {
      const cluster = ensureCluster(transaction, requireText(action.label, 'label'));
      const members = (action.ideas ?? []).map((reference) => transaction.touchedIdea(reference));

      for (const member of members) member.clusterId = cluster.id;
      summaries.push(`grouped ${members.map((member) => `"${member.label}"`).join(', ') || 'nothing'} as "${cluster.label}"`);

      return;
    }

    case 'foldCluster': {
      const cluster = touchedCluster(transaction, action.cluster);
      cluster.folded = Boolean(action.folded);
      summaries.push(`${cluster.folded ? 'folded' : 'opened'} the cluster "${cluster.label}"`);

      return;
    }

    case 'removeCluster': {
      const cluster = touchedCluster(transaction, action.cluster);

      for (const idea of board.ideas.filter((candidate) => candidate.clusterId === cluster.id)) {
        transaction.touch('idea', idea.id);
        idea.clusterId = null;
      }

      board.clusters = board.clusters.filter((candidate) => candidate.id !== cluster.id);
      summaries.push(`ungrouped the cluster "${cluster.label}"`);

      return;
    }
  }
}

function touchedCluster(transaction: BoardTransaction, reference: Reference): Cluster {
  const cluster = LabelUtil.findByReference(transaction.board.clusters, reference);

  if (!cluster) throw new BoardActionError(`No cluster matches "${reference}"`);
  transaction.touch('cluster', cluster.id);

  return cluster;
}
