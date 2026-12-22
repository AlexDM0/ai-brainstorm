import { describe, expect, test } from 'bun:test';
import { detailSide, shiftToClear } from './DetailPlacement.ts';

/** The detail tells of a balloon, so User must keep seeing that balloon. The hard cases are narrow windows and the edges. */

const area = { left: 24, right: 1076 };
const onRight = { left: 656, right: 1076 };
const onLeft = { left: 24, right: 444 };

function balloonAt(middle: number, width = 100) {
  return { left: middle - width / 2, right: middle + width / 2 };
}

describe('detailSide', () => {
  test('keeps to the usual side when there is room', () => {
    expect(detailSide(balloonAt(550), onRight, 1100, 'right')).toBe('right');
    expect(detailSide(balloonAt(550), onRight, 1100, 'left')).toBe('left');
  });

  test('takes the other side for a balloon near the edge', () => {
    expect(detailSide(balloonAt(1000), onRight, 1100, 'right')).toBe('left');
    expect(detailSide(balloonAt(80), onRight, 1100, 'left')).toBe('right');
  });

  test('takes the side with the most room when neither has enough', () => {
    const spanInNarrowWindow = { left: 456, right: 876 };

    expect(detailSide(balloonAt(500), spanInNarrowWindow, 900, 'right')).toBe('left');
    expect(detailSide(balloonAt(430), spanInNarrowWindow, 900, 'left')).toBe('right');
  });
});

describe('shiftToClear', () => {
  test('leaves the view alone when the balloon is clear', () => {
    expect(shiftToClear(balloonAt(550), onRight, area)).toBe(0);
    expect(shiftToClear(balloonAt(550), onLeft, area)).toBe(0);
  });

  test('moves the view away from the detail, by no more than is missing', () => {
    expect(shiftToClear(balloonAt(700), onRight, area)).toBe(-110);
    expect(shiftToClear(balloonAt(400), onLeft, area)).toBe(110);
  });

  test('starts from nothing, so that a balloon that drifts in is not jerked away', () => {
    expect(shiftToClear(balloonAt(591), onRight, area)).toBe(-1);
  });

  test('keeps a balloon that is too wide for the room inside the area', () => {
    expect(shiftToClear(balloonAt(500, 900), onRight, area)).toBe(-26);
    expect(shiftToClear(balloonAt(600, 900), onLeft, area)).toBe(26);
  });
});
