import { describe, expect, test } from 'bun:test';
import { overlayPlacement } from './OverlayPlacement.ts';

/** An overlay outside the area cannot be read or pressed. */

const area = { width: 1000, height: 600 };
const popover = { width: 360, height: 200 };

describe('overlayPlacement', () => {
  test('puts a hint right below the middle of the balloon', () => {
    expect(overlayPlacement('hint', { x: 500, y: 100, width: 80, height: 32 }, popover, area)).toEqual({ left: 500, top: 124 });
  });

  test('puts a popover below, a little to the left', () => {
    expect(overlayPlacement('popover', { x: 500, y: 100, width: 80, height: 32 }, popover, area)).toEqual({ left: 460, top: 126 });
  });

  test('moves a popover above when there is no room below', () => {
    expect(overlayPlacement('popover', { x: 500, y: 500, width: 80, height: 32 }, popover, area).top).toBe(274);
  });

  test('keeps a popover inside at both sides, and at the top of an area too low for it', () => {
    expect(overlayPlacement('popover', { x: 10, y: 100, width: 80, height: 32 }, popover, area).left).toBe(8);
    expect(overlayPlacement('popover', { x: 990, y: 100, width: 80, height: 32 }, popover, area).left).toBe(632);
    expect(overlayPlacement('popover', { x: 500, y: 100, width: 80, height: 32 }, popover, { width: 1000, height: 220 }).top).toBe(8);
  });
});
