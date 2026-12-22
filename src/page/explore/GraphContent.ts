import type { Board, Cluster, Idea, Research } from '../../shared/board.ts';
import { authorDots, escapeHtml, icon } from '../markup.ts';
import type { GraphEdge } from './layoutForces.ts';
import { NodeIdUtil } from './utils/NodeIdUtil.ts';

const HEAVY_FROM_DEPENDENTS = 4;
const MEDIUM_FROM_DEPENDENTS = 2;

export interface BalloonContent {
  markup:        string;
  classes:       string[];
  pinned:        boolean;
  openClusterId: string | null;
  /** Who raised the idea; a folded cluster and research have a colour of their own. */
  author:        Idea['author'] | 'folded' | 'research';
}

/** What the graph shows of a board, before anything has a place. */
export interface GraphContent {
  balloons:          Map<string, BalloonContent>;
  edges:             GraphEdge[];
  openClusterLabels: Map<string, string>;
}

/** The balloon that stands for an idea: its own, or that of the folded cluster it is in. */
export function nodeIdOfIdea(idea: Idea, clusters: Cluster[], everyClusterIsFolded: boolean): string | null {
  if (idea.place !== 'board') return null;
  const cluster = clusters.find((candidate) => candidate.id === idea.clusterId);

  return cluster && (cluster.folded || everyClusterIsFolded) ? NodeIdUtil.ofCluster(cluster.id) : idea.id;
}

/** The research that has a balloon. */
export function finishedResearchOn(board: Board): Research[] {
  return board.research.filter((item) => item.state === 'done');
}

export function graphContent(board: Board, everyClusterIsFolded: boolean): GraphContent {
  const ideas = board.ideas.filter((idea) => idea.place === 'board');
  const finishedResearch = finishedResearchOn(board);
  const nodeIds = new Map<string, string>();

  for (const idea of ideas) nodeIds.set(idea.id, nodeIdOfIdea(idea, board.clusters, everyClusterIsFolded) ?? idea.id);

  return {
    balloons: new Map([
      ...ideaBalloons(board, ideas, nodeIds),
      ...foldedClusterBalloons(board.clusters, ideas, everyClusterIsFolded),
      ...finishedResearch.map((item): [string, BalloonContent] => [NodeIdUtil.ofResearch(item.id), researchBalloon(item)]),
    ]),
    edges:             graphEdges(board, finishedResearch, nodeIds),
    openClusterLabels: new Map(
      board.clusters
        .filter((cluster) => !cluster.folded && !everyClusterIsFolded && ideas.some((idea) => idea.clusterId === cluster.id))
        .map((cluster) => [cluster.id, cluster.label]),
    ),
  };
}

function ideaBalloons(board: Board, ideas: Idea[], nodeIds: Map<string, string>): [string, BalloonContent][] {
  const dependentCounts = new Map<string, number>();

  for (const link of board.links) {
    if (link.kind !== 'buildsOn' || !nodeIds.has(link.from) || !nodeIds.has(link.to)) continue;
    dependentCounts.set(link.to, (dependentCounts.get(link.to) ?? 0) + 1);
  }

  return ideas.flatMap((idea): [string, BalloonContent][] => {
    if (nodeIds.get(idea.id) !== idea.id) return [];
    const weight = idea.pinned ? 3 : weightOf(dependentCounts.get(idea.id) ?? 0);

    return [[idea.id, {
      markup:        `${idea.pinned ? icon('pin', 13) : ''}${labelMarkup(idea.label)}`,
      classes:       [`weight-${weight}`, ...(idea.proposedCutReason ? ['proposed-cut'] : [])],
      pinned:        idea.pinned,
      openClusterId: idea.clusterId,
      author:        idea.author,
    }]];
  });
}

function weightOf(dependentCount: number): number {
  if (dependentCount >= HEAVY_FROM_DEPENDENTS) return 3;

  if (dependentCount >= MEDIUM_FROM_DEPENDENTS) return 2;

  return 1;
}

function foldedClusterBalloons(clusters: Cluster[], ideas: Idea[], everyClusterIsFolded: boolean): [string, BalloonContent][] {
  return clusters.flatMap((cluster): [string, BalloonContent][] => {
    const members = ideas.filter((idea) => idea.clusterId === cluster.id);

    if (!(cluster.folded || everyClusterIsFolded) || members.length === 0) return [];
    const authors = [...new Set(members.map((member) => member.author))];

    return [[NodeIdUtil.ofCluster(cluster.id), {
      markup:        `${authorDots(authors)}${labelMarkup(`${cluster.label} · ${members.length}`)}`,
      classes:       ['folded-cluster'],
      pinned:        false,
      openClusterId: null,
      author:        'folded',
    }]];
  });
}

function researchBalloon(item: Research): BalloonContent {
  return {
    markup:        `${icon('search', 12, 2.4)}${labelMarkup(`${item.id} · ${item.title || item.question}`)}`,
    classes:       ['research-node'],
    pinned:        false,
    openClusterId: null,
    author:        'research',
  };
}

function labelMarkup(label: string): string {
  return `<span class="balloon-label">${escapeHtml(label)}</span>`;
}

/** One line between two balloons at most; a tension or a choice is never hidden behind "builds on". */
function graphEdges(board: Board, finishedResearch: Research[], nodeIds: Map<string, string>): GraphEdge[] {
  const edges = new Map<string, GraphEdge>();

  const connect = (kind: GraphEdge['kind'], sourceId: string | undefined, targetId: string | undefined) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const id = [sourceId, targetId].sort().join('|');
    const existing = edges.get(id);

    if (existing && existing.kind !== 'buildsOn') return;
    edges.set(id, { id, kind, sourceId, targetId, source: sourceId, target: targetId });
  };

  for (const item of finishedResearch) {
    for (const ideaId of item.ideaIds) connect('research', NodeIdUtil.ofResearch(item.id), nodeIds.get(ideaId));
  }

  for (const link of board.links) connect(link.kind, nodeIds.get(link.from), nodeIds.get(link.to));

  return [...edges.values()];
}
