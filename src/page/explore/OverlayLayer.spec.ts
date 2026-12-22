import { afterEach, beforeEach, expect, test } from 'bun:test';
import { OverlayLayer } from './OverlayLayer.ts';

/** Enter on "Keep" keeps an idea and Enter without a focused button cuts it, so a change of the board may not take the focus. */

const pageDocument = globalThis.document;

class FakeButton {
  readonly dataset: { focusKey: string };
  isOnPage = true;

  constructor(focusKey: string) {
    this.dataset = { focusKey };
  }

  focus(): void {
    moveFocusTo(this);
  }

  remove(): void {
    this.isOnPage = false;

    if (activeElement === this) activeElement = null;
  }
}

let activeElement: FakeButton | null;
let buttons: FakeButton[];
let overlays: OverlayLayer;

function moveFocusTo(button: FakeButton): void {
  activeElement = button;
}

function drawButton(focusKey: string): FakeButton {
  const button = new FakeButton(focusKey);

  overlays.redraw(() => {
    buttons.push(button);
    overlays.add(Object.assign(Object.create(null), { remove: () => button.remove() }));
  });

  return button;
}

beforeEach(() => {
  activeElement = null;
  buttons = [];
  Object.assign(globalThis, { document: { get activeElement() { return activeElement; } } });
  const layer = Object.assign(Object.create(null), { append: () => {}, querySelectorAll: () => buttons.filter((button) => button.isOnPage) });
  overlays = new OverlayLayer({ layer, lasting: Object.assign(Object.create(null), { before: () => {} }), boxOf: () => null });
});

afterEach(() => {
  Object.assign(globalThis, { document: pageDocument });
});

test('a redraw keeps the focus on the same answer to the same question', () => {
  drawButton('keep parked cost').focus();
  const redrawn = drawButton('keep parked cost');

  expect(activeElement).toBe(redrawn);
});

test('a redraw gives no focus to the answer of another question', () => {
  drawButton('keep parked cost').focus();
  drawButton('keep parked time');

  expect(activeElement).toBeNull();
});
