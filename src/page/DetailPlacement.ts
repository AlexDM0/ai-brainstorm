const GAP_PIXELS = 16;

/** From left to right in the window. */
export interface Span {
  left:  number;
  right: number;
}

/** The idea that the open detail tells of, and the part of the window that it covers. */
export interface OpenDetail extends Span {
  ideaId: string;
}

export type Side = 'left' | 'right';

/** Where the detail opens: at its usual side, unless the view would have to move less for the other. */
export function detailSide(balloon: Span, spanOnRight: Span, windowWidth: number, usual: Side): Side {
  const spans: Record<Side, Span> = { right: spanOnRight, left: { left: windowWidth - spanOnRight.right, right: windowWidth - spanOnRight.left } };
  const other = usual === 'right' ? 'left' : 'right';

  return missingRoom(balloon, spans[other], other) < missingRoom(balloon, spans[usual], usual) ? other : usual;
}

/** How far the view moves sideways, so that the detail leaves its balloon clear; as little as will do, and never out of the area. */
export function shiftToClear(balloon: Span, detail: Span, area: Span): number {
  const side = detail.left + detail.right > area.left + area.right ? 'right' : 'left';
  const missing = missingRoom(balloon, detail, side);

  if (missing === 0) return 0;

  return side === 'right' ? -Math.min(missing, Math.max(balloon.left - area.left, 0)) : Math.min(missing, Math.max(area.right - balloon.right, 0));
}

function missingRoom(balloon: Span, detail: Span, side: Side): number {
  return Math.max(side === 'right' ? balloon.right + GAP_PIXELS - detail.left : detail.right + GAP_PIXELS - balloon.left, 0);
}
