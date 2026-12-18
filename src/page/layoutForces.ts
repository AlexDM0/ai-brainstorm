import type { Force, SimulationLinkDatum, SimulationNodeDatum } from 'd3-force';
import type { LinkKind } from '../shared/board.ts';

export interface Point {
  x: number;
  y: number;
}

export interface GraphNode extends SimulationNodeDatum {
  /** An idea's id, or `cluster:<clusterId>` for a folded cluster. */
  id:               string;
  ideaId:           string | null;
  foldedClusterId:  string | null;
  openClusterId:    string | null;
  pinned:           boolean;
  width:            number;
  height:           number;
  element:          HTMLElement;
  contentSignature: string;
}

export interface GraphEdge extends SimulationLinkDatum<GraphNode> {
  id:       string;
  kind:     LinkKind | 'research';
  sourceId: string;
  targetId: string;
}

/** A cluster, or a balloon that belongs to none: the layout moves each as one rigid body. */
export interface LayoutGroup {
  key:       string;
  members:   GraphNode[];
  isCluster: boolean;
  pinned:    boolean;
  left:      number;
  right:     number;
  top:       number;
  bottom:    number;
  centerX:   number;
  centerY:   number;
}

export const clusterPadding = 22;
export const clusterHeaderHeight = 22;
const memberGapX = 26;
const memberGapY = 18;
const groupGapX = 34;
const groupGapY = 26;
const groupRepulsion = 4000;
const groupRepulsionReach = 1600;
const memberRepulsion = 200;
const memberCohesion = 0.2;
const crossLinkStrength = 0.025;
const crossLinkSlack = 70;
const centeringStrength = 0.02;
const pinnedCenteringStrength = 0.07;
const separationStrength = 0.3;
const constraintPasses = 4;

export function groupKeyOf(node: GraphNode): string {
  return node.openClusterId ? `group:${node.openClusterId}` : node.id;
}

export function measureGroups(nodes: GraphNode[]): LayoutGroup[] {
  const membersByKey = new Map<string, GraphNode[]>();

  for (const node of nodes) {
    const key = groupKeyOf(node);
    const members = membersByKey.get(key) ?? [];
    members.push(node);
    membersByKey.set(key, members);
  }

  return [...membersByKey].map(([key, members]) => {
    const isCluster = members[0]!.openClusterId !== null;
    const padding = isCluster ? clusterPadding : 0;
    const left = Math.min(...members.map((node) => node.x! - node.width / 2)) - padding;
    const right = Math.max(...members.map((node) => node.x! + node.width / 2)) + padding;
    const top = Math.min(...members.map((node) => node.y! - node.height / 2)) - padding - (isCluster ? clusterHeaderHeight : 0);
    const bottom = Math.max(...members.map((node) => node.y! + node.height / 2)) + padding;

    return {
      key,
      members,
      isCluster,
      pinned:  members.some((member) => member.pinned),
      left,
      right,
      top,
      bottom,
      centerX: (left + right) / 2,
      centerY: (top + bottom) / 2,
    };
  });
}

/** Keeps each cluster clean on its own: members repel each other, hold together, and never overlap. */
export function withinClusterForce(): Force<GraphNode, GraphEdge> {
  let nodes: GraphNode[] = [];

  const force = (alpha: number) => {
    for (const group of measureGroups(nodes)) {
      if (!group.isCluster || group.members.length < 2) continue;
      const members = group.members;
      const centroidX = members.reduce((sum, member) => sum + member.x!, 0) / members.length;
      const centroidY = members.reduce((sum, member) => sum + member.y!, 0) / members.length;

      // Balloons are wide, so a cluster held tighter vertically ends up roughly square instead of a tall column.
      for (const member of members) {
        member.vx! += (centroidX - member.x!) * memberCohesion * alpha * 0.6;
        member.vy! += (centroidY - member.y!) * memberCohesion * alpha * 1.6;
      }

      for (let i = 0; i < members.length; i++) {
        const first = members[i]!;

        for (let j = i + 1; j < members.length; j++) {
          const second = members[j]!;
          const deltaX = second.x! - first.x!;
          const deltaY = second.y! - first.y!;
          const distanceSquared = Math.max(deltaX * deltaX + deltaY * deltaY, 25);
          const push = (memberRepulsion * alpha) / distanceSquared;
          first.vx! -= deltaX * push;
          first.vy! -= deltaY * push;
          second.vx! += deltaX * push;
          second.vy! += deltaY * push;
        }
      }

      separatePills(members);
    }
  };

  force.initialize = (newNodes: GraphNode[]) => {
    nodes = newNodes;
  };

  return force;
}

/** d3-force collides circles; balloons are pills, so this pushes overlapping rectangles apart along the shorter overlap. */
function separatePills(members: GraphNode[]): void {
  for (let i = 0; i < members.length; i++) {
    const first = members[i]!;

    for (let j = i + 1; j < members.length; j++) {
      const second = members[j]!;
      const deltaX = second.x! + second.vx! - (first.x! + first.vx!);
      const deltaY = second.y! + second.vy! - (first.y! + first.vy!);
      const overlapX = (first.width + second.width) / 2 + memberGapX - Math.abs(deltaX);
      const overlapY = (first.height + second.height) / 2 + memberGapY - Math.abs(deltaY);

      if (overlapX <= 0 || overlapY <= 0) continue;

      if (overlapX < overlapY) {
        const push = (overlapX / 2) * 0.7 * directionOf(deltaX);
        first.vx! -= push;
        second.vx! += push;
      } else {
        const push = (overlapY / 2) * 0.7 * directionOf(deltaY);
        first.vy! -= push;
        second.vy! += push;
      }
    }
  }
}

interface GroupLayoutOptions {
  crossEdges: () => GraphEdge[];
  areaSize:   () => { width: number; height: number };
}

/**
 * Moves whole groups, never single members: groups repel like charges, never overlap, are drawn together by the links
 * between them, and stay inside the area. A group's shape is left to the within-cluster force.
 */
export function betweenGroupsForce(options: GroupLayoutOptions): Force<GraphNode, GraphEdge> {
  let nodes: GraphNode[] = [];

  const force = (alpha: number) => {
    const groups = measureGroups(nodes);
    const groupByKey = new Map(groups.map((group) => [group.key, group]));
    const velocityChange = new Map(groups.map((group) => [group.key, { x: 0, y: 0 }]));
    const weightOf = (group: LayoutGroup) => Math.sqrt(group.members.length);

    const nudge = (group: LayoutGroup, x: number, y: number) => {
      const change = velocityChange.get(group.key)!;
      change.x += x;
      change.y += y;
    };

    for (let i = 0; i < groups.length; i++) {
      const first = groups[i]!;

      for (let j = i + 1; j < groups.length; j++) {
        const second = groups[j]!;
        const deltaX = second.centerX - first.centerX;
        const deltaY = second.centerY - first.centerY;
        const distanceSquared = Math.max(deltaX * deltaX + deltaY * deltaY, 100);

        if (distanceSquared < groupRepulsionReach * groupRepulsionReach) {
          const push = (groupRepulsion * alpha) / distanceSquared;
          nudge(first, -deltaX * push * weightOf(second) / weightOf(first), -deltaY * push * weightOf(second) / weightOf(first));
          nudge(second, deltaX * push * weightOf(first) / weightOf(second), deltaY * push * weightOf(first) / weightOf(second));
        }

        const overlapX = Math.min(first.right, second.right) - Math.max(first.left, second.left) + groupGapX;
        const overlapY = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) + groupGapY;

        if (overlapX > 0 && overlapY > 0) {
          const firstShare = weightOf(second) / (weightOf(first) + weightOf(second));

          if (overlapX < overlapY) {
            const push = overlapX * separationStrength * directionOf(deltaX);
            nudge(first, -push * firstShare, 0);
            nudge(second, push * (1 - firstShare), 0);
          } else {
            const push = overlapY * separationStrength * directionOf(deltaY);
            nudge(first, 0, -push * firstShare);
            nudge(second, 0, push * (1 - firstShare));
          }
        }
      }
    }

    for (const edge of options.crossEdges()) {
      const sourceNode = nodes.find((node) => node.id === edge.sourceId);
      const targetNode = nodes.find((node) => node.id === edge.targetId);

      if (!sourceNode || !targetNode) continue;
      const first = groupByKey.get(groupKeyOf(sourceNode));
      const second = groupByKey.get(groupKeyOf(targetNode));

      if (!first || !second || first === second) continue;
      const deltaX = second.centerX - first.centerX;
      const deltaY = second.centerY - first.centerY;
      const distance = Math.max(Math.hypot(deltaX, deltaY), 1);
      const restingDistance = radiusOf(first) + radiusOf(second) + crossLinkSlack;
      const pull = ((distance - restingDistance) / distance) * crossLinkStrength * alpha * (edge.kind === 'buildsOn' ? 1 : 0.5);
      nudge(first, deltaX * pull / weightOf(first), deltaY * pull / weightOf(first));
      nudge(second, -deltaX * pull / weightOf(second), -deltaY * pull / weightOf(second));
    }

    const { width, height } = options.areaSize();

    for (const group of groups) {
      // A wide area pulls harder vertically than sideways, so the groups spread to the area's shape.
      const centering = (group.pinned ? pinnedCenteringStrength : centeringStrength) * alpha;
      const aspect = width > 0 && height > 0 ? width / height : 1;
      nudge(group, (width / 2 - group.centerX) * centering / aspect, (height / 2 - group.centerY) * centering * aspect);
    }

    for (const group of groups) {
      const change = velocityChange.get(group.key)!;

      for (const member of group.members) {
        member.vx! += change.x;
        member.vy! += change.y;
      }
    }
  };

  force.initialize = (newNodes: GraphNode[]) => {
    nodes = newNodes;
  };

  return force;
}

/**
 * The hard rule after each step of movement: groups that still overlap are moved apart directly, the lighter one
 * further, along the axis that needs the shorter move. There are no walls; the view zooms to fit instead.
 */
export function separateGroups(nodes: GraphNode[]): void {
  for (let pass = 0; pass < constraintPasses; pass++) {
    const groups = measureGroups(nodes);
    let moved = false;

    for (let i = 0; i < groups.length; i++) {
      const first = groups[i]!;

      for (let j = i + 1; j < groups.length; j++) {
        const second = groups[j]!;
        const overlapX = Math.min(first.right, second.right) - Math.max(first.left, second.left) + groupGapX;
        const overlapY = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) + groupGapY;

        if (overlapX <= 0 || overlapY <= 0) continue;
        moved = true;
        const alongX = overlapX < overlapY;
        const overlap = alongX ? overlapX : overlapY;
        const direction = directionOf(alongX ? second.centerX - first.centerX : second.centerY - first.centerY);
        const firstShare = second.members.length / (first.members.length + second.members.length);
        const firstMove = -overlap * firstShare * direction;
        const secondMove = overlap * (1 - firstShare) * direction;
        shiftGroup(first, alongX ? firstMove : 0, alongX ? 0 : firstMove);
        shiftGroup(second, alongX ? secondMove : 0, alongX ? 0 : secondMove);
      }
    }

    if (!moved) return;
  }
}

function shiftGroup(group: LayoutGroup, shiftX: number, shiftY: number): void {
  group.left += shiftX;
  group.right += shiftX;
  group.top += shiftY;
  group.bottom += shiftY;
  group.centerX += shiftX;
  group.centerY += shiftY;

  for (const member of group.members) {
    member.x! += shiftX;
    member.y! += shiftY;
  }
}

function radiusOf(group: LayoutGroup): number {
  return ((group.right - group.left) + (group.bottom - group.top)) / 4;
}

function directionOf(delta: number): number {
  if (delta === 0) return Math.random() < 0.5 ? -1 : 1;

  return Math.sign(delta);
}
