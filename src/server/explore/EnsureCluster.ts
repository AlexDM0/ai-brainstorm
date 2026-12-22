import type { Cluster } from '../../shared/board.ts';
import type { BoardTransaction } from '../transaction/BoardTransaction.ts';
import { LabelUtil } from '../transaction/utils/LabelUtil.ts';
import { IdentifierUtil } from './utils/IdentifierUtil.ts';

/** The cluster with this label, made when there is none yet. */
export function ensureCluster(transaction: BoardTransaction, label: string): Cluster {
  const clusters = transaction.board.clusters;
  const existing = clusters.find((cluster) => LabelUtil.isSameLabel(cluster.label, label));

  if (existing) return existing;

  const cluster: Cluster = {
    id:       IdentifierUtil.freeIdentifier(`cluster-${IdentifierUtil.slugOf(label)}`, clusters.map((candidate) => candidate.id)),
    label:    label.trim(),
    folded:   false,
    revision: 0,
  };

  transaction.touch('cluster', cluster.id);
  clusters.push(cluster);

  return cluster;
}
