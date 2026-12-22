import type { NodeBox } from './GraphViewport.ts';
import { type OverlayKind, overlayPlacement } from './OverlayPlacement.ts';

interface OverlayLayerOptions {
  layer:   HTMLElement;
  /** Stays on the page, on top of what comes and goes: to take it off and put it back would take its focus. */
  lasting: HTMLElement;
  boxOf(nodeId: string): NodeBox | null;
}

interface Anchored {
  element: HTMLElement;
  nodeId:  string;
  kind:    OverlayKind;
}

/** What lies on top of the graph; what belongs to a balloon follows it while it moves. */
export class OverlayLayer {
  private anchored: Anchored[] = [];

  private passing: HTMLElement[] = [];

  constructor(private readonly options: OverlayLayerOptions) {
    options.layer.append(options.lasting);
  }

  /** Replaces what comes and goes; a button with a focus key keeps the focus, or Enter would no longer do what it says. */
  redraw(addOverlays: () => void): void {
    const focusKey = this.keyedButtons().find((button) => button === document.activeElement)?.dataset.focusKey;

    for (const element of this.passing) element.remove();
    this.passing = [];
    this.anchored = [];
    addOverlays();
    this.position();

    if (focusKey !== undefined) this.keyedButtons().find((button) => button.dataset.focusKey === focusKey)?.focus({ preventScroll: true });
  }

  private keyedButtons(): HTMLElement[] {
    return [...this.options.layer.querySelectorAll<HTMLElement>('[data-focus-key]')];
  }

  add(element: HTMLElement): void {
    this.passing.push(element);
    this.options.lasting.before(element);
  }

  addAt(nodeId: string, kind: OverlayKind, element: HTMLElement): void {
    this.anchored.push({ element, nodeId, kind });
    this.add(element);
  }

  position(): void {
    const { layer, boxOf } = this.options;
    const area = { width: layer.clientWidth, height: layer.clientHeight };

    for (const { element, nodeId, kind } of this.anchored) {
      const box = boxOf(nodeId);

      if (!box) continue;
      const { left, top } = overlayPlacement(kind, box, { width: element.offsetWidth, height: element.offsetHeight }, area);
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
    }
  }
}
