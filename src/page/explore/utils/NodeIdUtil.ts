const CLUSTER_PREFIX = 'cluster:';
const RESEARCH_PREFIX = 'research:';

function ofCluster(clusterId: string): string {
  return `${CLUSTER_PREFIX}${clusterId}`;
}

function ofResearch(researchId: string): string {
  return `${RESEARCH_PREFIX}${researchId}`;
}

function clusterIdIn(nodeId: string): string | null {
  return nodeId.startsWith(CLUSTER_PREFIX) ? nodeId.slice(CLUSTER_PREFIX.length) : null;
}

function researchIdIn(nodeId: string): string | null {
  return nodeId.startsWith(RESEARCH_PREFIX) ? nodeId.slice(RESEARCH_PREFIX.length) : null;
}

function ideaIdIn(nodeId: string): string | null {
  return clusterIdIn(nodeId) === null && researchIdIn(nodeId) === null ? nodeId : null;
}

/** The id of a balloon tells what it stands for: an idea has its own id, a folded cluster and research have a prefix. */
export const NodeIdUtil = { ofCluster, ofResearch, clusterIdIn, researchIdIn, ideaIdIn } as const;
