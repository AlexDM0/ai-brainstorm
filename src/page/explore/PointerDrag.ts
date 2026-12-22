const DRAG_FROM_PIXELS = 4;

interface PointerDragOptions {
  /** On the element while the pointer drags. */
  draggingClass: string;
  startsAt?(target: EventTarget | null): boolean;
  onStart?(): void;
  /** The distance is counted from the last move. */
  onDrag(event: PointerEvent, deltaX: number, deltaY: number): void;
  onEnd?(): void;
  /** The pointer was pressed and released in about the same place. */
  onClick(event: PointerEvent): void;
}

/** Tells a drag from a click on one element. */
export function followPointerDrag(element: HTMLElement, options: PointerDragOptions): void {
  let lastX = 0;
  let lastY = 0;
  let state: 'up' | 'pressed' | 'dragging' = 'up';

  element.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || (options.startsAt && !options.startsAt(event.target))) return;
    lastX = event.clientX;
    lastY = event.clientY;
    state = 'pressed';
    element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove', (event) => {
    if (state === 'up') return;
    const deltaX = event.clientX - lastX;
    const deltaY = event.clientY - lastY;

    if (state === 'pressed') {
      if (Math.hypot(deltaX, deltaY) < DRAG_FROM_PIXELS) return;
      state = 'dragging';
      element.classList.add(options.draggingClass);
      options.onStart?.();
    }

    lastX = event.clientX;
    lastY = event.clientY;
    options.onDrag(event, deltaX, deltaY);
  });
  element.addEventListener('pointerup', (event) => {
    if (state === 'pressed') options.onClick(event);
    letGo();
  });
  // The browser can take the pointer back before the button is released.
  element.addEventListener('lostpointercapture', letGo);

  function letGo(): void {
    const wasDrag = state === 'dragging';
    state = 'up';
    element.classList.remove(options.draggingClass);

    if (wasDrag) options.onEnd?.();
  }
}
