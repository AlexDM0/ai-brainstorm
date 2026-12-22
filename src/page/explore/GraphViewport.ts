import type { Point } from './layoutForces.ts';

const FIT_MARGIN_PIXELS = 24;
const MINIMUM_SCALE = 0.2;
const MAXIMUM_SCALE = 2.5;

// Folding and unfolding at different scales keeps the clusters from flickering between the two.
const FOLD_BELOW_SCALE = 0.45;
const UNFOLD_ABOVE_SCALE = 0.55;

export interface Size {
  width:  number;
  height: number;
}

export interface Bounds {
  left:   number;
  right:  number;
  top:    number;
  bottom: number;
}

/** A balloon as it lies in the area on screen, named by its centre. */
export interface NodeBox extends Point, Size {}

/** Which part of the graph is in view. It fits everything until User zooms or pans, and then stays where User put it. */
export class GraphViewport {
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private isFollowingFit = true;
  private isZoomedOut = false;

  followsFit(): boolean {
    return this.isFollowingFit;
  }

  /** Far enough out by hand that only the subjects can be read. */
  showsOnlySubjects(): boolean {
    return this.isZoomedOut;
  }

  followFit(): void {
    this.isFollowingFit = true;
  }

  zoomAround(factor: number, anchor: Point): void {
    const scale = Math.min(Math.max(this.scale * factor, MINIMUM_SCALE), MAXIMUM_SCALE);
    const applied = scale / this.scale;
    this.scale = scale;
    this.offsetX = anchor.x - (anchor.x - this.offsetX) * applied;
    this.offsetY = anchor.y - (anchor.y - this.offsetY) * applied;
    this.isFollowingFit = false;
  }

  panBy(deltaX: number, deltaY: number): void {
    this.offsetX += deltaX;
    this.offsetY += deltaY;
    this.isFollowingFit = false;
  }

  /** Moves the view for what lies over it, and still follows the fit. */
  shiftBy(deltaX: number): void {
    this.offsetX += deltaX;
  }

  /** Tells if `showsOnlySubjects` has another answer than before. */
  noticeZoomLevel(): boolean {
    const wasZoomedOut = this.isZoomedOut;
    this.isZoomedOut = !this.isFollowingFit && this.scale < (wasZoomedOut ? UNFOLD_ABOVE_SCALE : FOLD_BELOW_SCALE);

    return this.isZoomedOut !== wasZoomedOut;
  }

  /**
   * Zooms out just enough to show all of the bounds, and centres them; it never zooms in past full size. With a share
   * below 1 it goes only that part of the way, so that a view that fits again and again glides there.
   */
  fit(bounds: Bounds[], area: Size, share = 1): void {
    if (!this.isFollowingFit || area.width <= 0 || area.height <= 0 || bounds.length === 0) return;
    const left = Math.min(...bounds.map((box) => box.left));
    const right = Math.max(...bounds.map((box) => box.right));
    const top = Math.min(...bounds.map((box) => box.top));
    const bottom = Math.max(...bounds.map((box) => box.bottom));
    const scale = Math.min(1, (area.width - FIT_MARGIN_PIXELS * 2) / (right - left), (area.height - FIT_MARGIN_PIXELS * 2) / (bottom - top));
    this.offsetX += (area.width / 2 - ((left + right) / 2) * scale - this.offsetX) * share;
    this.offsetY += (area.height / 2 - ((top + bottom) / 2) * scale - this.offsetY) * share;
    this.scale += (scale - this.scale) * share;
  }

  boxInArea(box: NodeBox): NodeBox {
    return { x: box.x * this.scale + this.offsetX, y: box.y * this.scale + this.offsetY, width: box.width * this.scale, height: box.height * this.scale };
  }

  pointInGraph(point: Point): Point {
    return { x: (point.x - this.offsetX) / this.scale, y: (point.y - this.offsetY) / this.scale };
  }

  cssTransform(): string {
    return `translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.scale})`;
  }
}
