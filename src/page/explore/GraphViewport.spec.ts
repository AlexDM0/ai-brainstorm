import { describe, expect, test } from 'bun:test';
import { GraphViewport } from './GraphViewport.ts';

/** User loses the way when the view moves unasked: what is under the pointer stays there, and the fit gives way to User. */

const area = { width: 1000, height: 500 };
const wide = [{ left: 0, right: 1904, top: 0, bottom: 100 }];
const small = [{ left: 100, right: 300, top: 100, bottom: 200 }];

function scaleOf(viewport: GraphViewport): number {
  return viewport.boxInArea({ x: 0, y: 0, width: 1, height: 1 }).width;
}

describe('GraphViewport', () => {
  test('zooms out to fit, with a margin, and centres', () => {
    const viewport = new GraphViewport();
    viewport.fit(wide, area);

    expect(viewport.cssTransform()).toBe('translate(24px, 225px) scale(0.5)');
  });

  test('never zooms in past full size to fit', () => {
    const viewport = new GraphViewport();
    viewport.fit(small, area);

    expect(viewport.cssTransform()).toBe('translate(300px, 100px) scale(1)');
  });

  test('keeps the point under the pointer in place while zooming', () => {
    const viewport = new GraphViewport();
    const pointer = { x: 320, y: 140 };
    viewport.panBy(30, -20);
    const before = viewport.pointInGraph(pointer);
    viewport.zoomAround(1.7, pointer);
    const after = viewport.pointInGraph(pointer);

    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  test('stays where User put it until the fit is asked for again', () => {
    const viewport = new GraphViewport();
    viewport.panBy(10, 10);
    viewport.fit(wide, area);
    expect(viewport.cssTransform()).toBe('translate(10px, 10px) scale(1)');

    viewport.followFit();
    viewport.fit(wide, area);
    expect(viewport.cssTransform()).toContain('scale(0.5)');
  });

  test('keeps following the fit when it is shifted, and fits from anew', () => {
    const viewport = new GraphViewport();
    viewport.fit(wide, area);
    viewport.shiftBy(-50);
    expect(viewport.cssTransform()).toBe('translate(-26px, 225px) scale(0.5)');
    expect(viewport.followsFit()).toBe(true);

    viewport.fit(wide, area);
    expect(viewport.cssTransform()).toBe('translate(24px, 225px) scale(0.5)');
  });

  test('glides to the fit when it goes a part of the way each time', () => {
    const viewport = new GraphViewport();
    viewport.fit(wide, area, 0.5);
    expect(viewport.cssTransform()).toBe('translate(12px, 112.5px) scale(0.75)');

    for (let i = 0; i < 40; i++) viewport.fit(wide, area, 0.5);
    const { x, y, width } = viewport.boxInArea({ x: 952, y: 50, width: 100, height: 32 });

    expect([x, y, width].map(Math.round)).toEqual([500, 250, 50]);
  });

  test('does not fit an area that is not on screen', () => {
    const viewport = new GraphViewport();
    viewport.fit(wide, { width: 0, height: 0 });

    expect(viewport.cssTransform()).toBe('translate(0px, 0px) scale(1)');
  });

  test('stops zooming at both ends', () => {
    const viewport = new GraphViewport();
    viewport.zoomAround(1000, { x: 0, y: 0 });
    expect(viewport.cssTransform()).toContain('scale(2.5)');
    viewport.zoomAround(0.00001, { x: 0, y: 0 });
    expect(viewport.cssTransform()).toContain('scale(0.2)');
  });

  test('turns to subjects below one scale and back above a higher one', () => {
    const viewport = new GraphViewport();

    const noticeAt = (factor: number) => {
      viewport.zoomAround(factor, { x: 0, y: 0 });

      return [viewport.noticeZoomLevel(), viewport.showsOnlySubjects()];
    };

    expect(noticeAt(0.5)).toEqual([false, false]);
    expect(noticeAt(0.8)).toEqual([true, true]);
    expect(noticeAt(1.25)).toEqual([false, true]);
    expect(noticeAt(1.25)).toEqual([true, false]);
  });

  test('never folds while zooming in from a fit that is far out, and folds once User zooms out', () => {
    const viewport = new GraphViewport();
    viewport.fit([{ left: 0, right: 2975, top: 0, bottom: 100 }], area);
    expect(scaleOf(viewport)).toBeCloseTo(0.32);

    const noticeAt = (factor: number) => {
      viewport.zoomAround(factor, { x: 0, y: 0 });

      return [viewport.noticeZoomLevel(), viewport.showsOnlySubjects()];
    };

    expect(noticeAt(1.25)).toEqual([false, false]);
    expect(noticeAt(1)).toEqual([false, false]);
    expect(noticeAt(0.8)).toEqual([true, true]);
    expect(noticeAt(1.25)).toEqual([false, true]);
  });

  test('never zooms in to zoom out from a fit below the usual minimum', () => {
    const viewport = new GraphViewport();
    viewport.fit([{ left: 0, right: 9520, top: 0, bottom: 100 }], area);
    const fitted = viewport.cssTransform();
    expect(scaleOf(viewport)).toBeCloseTo(0.1);

    viewport.zoomAround(0.8, { x: 0, y: 0 });
    expect(viewport.cssTransform()).toBe(fitted);

    viewport.zoomAround(1.25, { x: 0, y: 0 });
    expect(scaleOf(viewport)).toBeCloseTo(0.125);
  });

  test('shows the ideas again when it goes to one cluster, which is not the fit of everything', () => {
    const viewport = new GraphViewport();
    viewport.zoomAround(0.3, { x: 0, y: 0 });
    viewport.noticeZoomLevel();
    viewport.followFit('cost');

    expect([viewport.noticeZoomLevel(), viewport.showsOnlySubjects()]).toEqual([true, false]);
    expect([viewport.followsFit(), viewport.followedClusterId()]).toEqual([false, 'cost']);

    viewport.fit(small, area);
    expect(viewport.cssTransform()).toBe('translate(300px, 100px) scale(1)');
  });

  test('stays still once User drags a balloon of the cluster it went to, and goes on fitting everything', () => {
    const viewport = new GraphViewport();
    viewport.followFit('cost');
    viewport.letGoOfCluster();
    viewport.fit(wide, area);
    expect(viewport.cssTransform()).toBe('translate(0px, 0px) scale(1)');

    viewport.followFit();
    viewport.letGoOfCluster();
    expect(viewport.followsFit()).toBe(true);
  });

  test('shows the ideas again when it fits, however far out that is', () => {
    const viewport = new GraphViewport();
    viewport.zoomAround(0.3, { x: 0, y: 0 });
    viewport.noticeZoomLevel();
    viewport.followFit();

    expect(viewport.noticeZoomLevel()).toBe(true);
    expect(viewport.showsOnlySubjects()).toBe(false);
  });

  test('gives the place on screen of a box in the graph', () => {
    const viewport = new GraphViewport();
    viewport.zoomAround(2, { x: 0, y: 0 });
    viewport.panBy(5, 7);

    expect(viewport.boxInArea({ x: 10, y: 20, width: 30, height: 4 })).toEqual({ x: 25, y: 47, width: 60, height: 8 });
  });
});
