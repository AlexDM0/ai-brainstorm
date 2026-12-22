import type { Cluster } from '../../shared/board.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { LabelUtil } from '../transaction/utils/LabelUtil.ts';
import { takenIdentifiers } from './TakenIdentifiers.ts';
import { IdentifierUtil } from './utils/IdentifierUtil.ts';

/** The cluster with this id or label, made with it as the label when there is none yet. */
export function ensureCluster(transaction: BoardTransaction, idOrLabel: string): Cluster {
  const label = idOrLabel.trim();
  const clusters = transaction.board.clusters;
  const existing = LabelUtil.findByReference(clusters, label);

  if (existing) return existing;

  const cluster: Cluster = {
    id:       IdentifierUtil.freeIdentifier(`cluster-${IdentifierUtil.slugOf(label)}`, takenIdentifiers(transaction, 'cluster')),
    label,
    folded:   false,
    revision: 0,
  };

  transaction.touch('cluster', cluster.id);
  clusters.push(cluster);

  return cluster;
}
