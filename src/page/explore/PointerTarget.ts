const NODE_RELEASE_MILLISECONDS = 220;

/** What the pointer is on, as far as Explore acts on it. */
interface PointedAt {
  nodeId:      string | null;
  arrivalId:   string | null;
  rowId:       string | null;
  /** In what the page asks or tells about a balloon. */
  isInPopover: boolean;
}

interface PointerTargetOptions {
  onNode(nodeId: string | null): void;
  onArrival(ideaId: string | null): void;
  onRow(ideaId: string | null): void;
}

/**
 * Tells what the pointer is on by looking at the page. An element that is replaced or removed under the pointer never
 * says that the pointer left it, so arrivals and departures alone would leave it hovered. A balloon stays pointed at
 * while the pointer is in its popover, and for a moment on the way there.
 */
export class PointerTarget {
  private place:            { x: number; y: number } | null = null;
  /** While a button is held, the element that was pressed keeps the pointer. */
  private isHeld = false;
  private pointedAt = pointedAtBy(null);
  private nodeReleaseTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: PointerTargetOptions) {
    const page = document.documentElement;

    for (const type of ['pointerover', 'pointermove', 'pointerdown', 'pointerup'] as const) {
      page.addEventListener(type, (event) => {
        this.place = { x: event.clientX, y: event.clientY };
        this.isHeld = event.buttons !== 0;
      });
    }

    // Dragging a possibility sends no pointer events.
    for (const type of ['dragover', 'drop'] as const) {
      page.addEventListener(type, (event) => {
        this.place = { x: event.clientX, y: event.clientY };
        this.isHeld = false;
      });
    }

    page.addEventListener('pointerover', ({ target }) => this.take(target instanceof Element ? target : null, true));
    page.addEventListener('pointerleave', () => {
      this.place = null;
      this.take(null, true);
    });
  }

  /** Looks again, after the page changed. */
  refresh(): void {
    if (!this.isHeld) this.take(this.place && document.elementFromPoint(this.place.x, this.place.y), false);
  }

  /** `hasMoved` is false when the page changed under a pointer that lay still. */
  private take(element: Element | null, hasMoved: boolean): void {
    const pointedAt = pointedAtBy(element);

    if (isSameTarget(pointedAt, this.pointedAt)) return;
    this.pointedAt = pointedAt;
    clearTimeout(this.nodeReleaseTimer);

    const { nodeId, arrivalId, rowId, isInPopover } = pointedAt;
    const { onNode, onArrival, onRow } = this.options;
    onArrival(arrivalId);
    onRow(rowId);

    if (isInPopover) return;

    if (nodeId === null && hasMoved) this.nodeReleaseTimer = setTimeout(() => onNode(null), NODE_RELEASE_MILLISECONDS);
    else onNode(nodeId);
  }
}

function pointedAtBy(element: Element | null): PointedAt {
  const around = (selector: string) => element?.closest<HTMLElement>(selector) ?? null;

  return {
    nodeId:      around('.balloon:not(.leaving)')?.dataset.nodeId ?? null,
    arrivalId:   around('.arrival')?.dataset.ideaId ?? null,
    rowId:       around('.holding-row')?.dataset.ideaId ?? null,
    isInPopover: around('.overlay-layer .popover') !== null,
  };
}

function isSameTarget(first: PointedAt, second: PointedAt): boolean {
  return first.nodeId === second.nodeId && first.arrivalId === second.arrivalId && first.rowId === second.rowId && first.isInPopover === second.isInPopover;
}
