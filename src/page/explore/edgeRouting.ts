import type { NodeBox } from './GraphViewport.ts';
import type { GraphEdge, GraphNode, Point } from './layoutForces.ts';

/**
 * The hidden support node of one line, as vis-network's dynamic edges have: a member of the physics that balloons and
 * other lines push around, and that pushes balloons back. The line is drawn as a curve bending towards it.
 */
export interface ControlPoint {
  x:         number;
  y:         number;
  velocityX: number;
  velocityY: number;
}

// Each line is two springs, from its start to the support node and from there to its end, as in vis-network.
const springConstant = 0.04;
const springRestShare = 0.45;
const balloonRepulsion = 2500;
const supportRepulsion = 1200;
const repulsionSoftening = 30;
const repulsionReach = 420;
const maximumForce = 6;
const reactionShare = 0.5;
const damping = 0.55;

interface Strand {
  control: ControlPoint;
  source:  GraphNode;
  target:  GraphNode;
}

/**
 * Moves every support node one step, and pushes balloons back by half the force they exert on it, so the layout
 * makes room for the lines without them shoving balloons around.
 */
export function routeEdges(controls: Map<string, ControlPoint>, edges: GraphEdge[], nodesById: Map<string, GraphNode>): void {
  const balloons = [...nodesById.values()];
  const strands: Strand[] = [];

  for (const edge of edges) {
    const source = nodesById.get(edge.sourceId);
    const target = nodesById.get(edge.targetId);

    if (source?.x === undefined || target?.x === undefined) continue;
    let control = controls.get(edge.id);

    if (!control || !Number.isFinite(control.x) || !Number.isFinite(control.y)) {
      control = { x: (source.x + target.x) / 2, y: (source.y! + target.y!) / 2, velocityX: 0, velocityY: 0 };
      controls.set(edge.id, control);
    }

    strands.push({ control, source, target });
  }

  for (const strand of strands) {
    const { control, source, target } = strand;
    const restLength = Math.hypot(target.x! - source.x!, target.y! - source.y!) * springRestShare;
    let forceX = 0;
    let forceY = 0;

    for (const end of [source, target]) {
      const deltaX = end.x! - control.x;
      const deltaY = end.y! - control.y;
      const distance = Math.max(Math.hypot(deltaX, deltaY), 0.01);
      const pull = (springConstant * (distance - restLength)) / distance;

      forceX += deltaX * pull;
      forceY += deltaY * pull;
    }

    for (const balloon of balloons) {
      if (balloon === source || balloon === target) continue;

      // Measured to the balloon's edge, not its centre, so a long label keeps lines as far away as a short one.
      const gap = Math.hypot(
        Math.max(Math.abs(control.x - balloon.x!) - balloon.width / 2, 0),
        Math.max(Math.abs(control.y - balloon.y!) - balloon.height / 2, 0),
      );

      if (gap > repulsionReach) continue;
      const push = repel(control.x - balloon.x!, control.y - balloon.y!, balloonRepulsion, gap);

      forceX += push.x;
      forceY += push.y;
      balloon.vx! -= push.x * reactionShare;
      balloon.vy! -= push.y * reactionShare;
    }

    for (const other of strands) {
      if (other === strand) continue;
      const deltaX = control.x - other.control.x;
      const deltaY = control.y - other.control.y;
      const distance = Math.hypot(deltaX, deltaY);

      if (distance > repulsionReach) continue;
      const push = repel(deltaX, deltaY, supportRepulsion, distance);

      forceX += push.x;
      forceY += push.y;
    }

    control.velocityX = (control.velocityX + forceX) * damping;
    control.velocityY = (control.velocityY + forceY) * damping;
  }

  for (const { control } of strands) {
    control.x += control.velocityX;
    control.y += control.velocityY;
  }
}

/** An inverse-square push along the given direction, softened near zero and capped, as vis-network's repulsion is. */
function repel(directionX: number, directionY: number, strength: number, distance: number): Point {
  const length = Math.hypot(directionX, directionY);

  if (length === 0) return { x: 0, y: 0 };
  const magnitude = Math.min(strength / (distance + repulsionSoftening) ** 2, maximumForce);

  return { x: (directionX / length) * magnitude, y: (directionY / length) * magnitude };
}

/**
 * A quadratic curve with the support node as its control point, so it bends towards the node, as vis-network draws.
 * A line that carries an arrow stops at the target balloon's edge, so the arrowhead shows instead of hiding under it.
 */
export function curveTowards(source: NodeBox, control: ControlPoint, target: NodeBox, stopAtEdge = false): string {
  if (!stopAtEdge) return `M ${source.x} ${source.y} Q ${control.x} ${control.y} ${target.x} ${target.y}`;

  const pointAt = (position: number) => ({
    x: (1 - position) ** 2 * source.x + 2 * position * (1 - position) * control.x + position ** 2 * target.x,
    y: (1 - position) ** 2 * source.y + 2 * position * (1 - position) * control.y + position ** 2 * target.y,
  });

  const insideTarget = (point: Point) =>
    Math.abs(point.x - target.x) <= target.width / 2 + 3 && Math.abs(point.y - target.y) <= target.height / 2 + 3;

  let position = 1;

  while (position > 0.5 && insideTarget(pointAt(position))) position -= 0.01;
  // The control point of the shortened curve: the first de Casteljau split of the original at that position.
  const endControlX = (1 - position) * source.x + position * control.x;
  const endControlY = (1 - position) * source.y + position * control.y;
  const end = pointAt(position);

  return `M ${source.x} ${source.y} Q ${endControlX} ${endControlY} ${end.x} ${end.y}`;
}
