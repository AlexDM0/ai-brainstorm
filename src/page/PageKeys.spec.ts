import { describe, expect, test } from 'bun:test';
import type { Phase } from '../shared/board.ts';
import { type PageSituation, pageCommandFor } from './PageKeys.ts';

/** A key that the page takes is lost to the browser and to the graph, so it is taken only where it has a meaning. */

function situationIn(phase: Phase, fields: Partial<PageSituation> = {}): PageSituation {
  return { board: { phase, modelStarted: true }, isAsking: false, focusIsOnPage: true, otherAnswerShows: true, ...fields };
}

const pressed = (key: string, shiftKey = false) => ({ key, shiftKey });

describe('pageCommandFor', () => {
  test('undoes with Z in Model, Decide and Plan, and leaves Z in Explore to the graph', () => {
    const commandsIn = (key: string) => (['explore', 'model', 'decide', 'plan'] as const).map((phase) => pageCommandFor(pressed(key), situationIn(phase))?.kind ?? null);

    expect(commandsIn('z')).toEqual([null, 'undo', 'undo', 'undo']);
    expect(commandsIn('Z')).toEqual([null, 'undo', 'undo', 'undo']);
  });

  test('goes to Other with Tab in Decide while nothing has the focus', () => {
    expect(pageCommandFor(pressed('Tab'), situationIn('decide'))).toEqual({ kind: 'typeOtherAnswer' });
  });

  test('leaves Tab to the browser without the field, from a focused card or button, backwards, and on the other pages', () => {
    expect(pageCommandFor(pressed('Tab'), situationIn('decide', { otherAnswerShows: false }))).toBeNull();
    expect(pageCommandFor(pressed('Tab'), situationIn('decide', { focusIsOnPage: false }))).toBeNull();
    expect(pageCommandFor(pressed('Tab', true), situationIn('decide'))).toBeNull();
    expect(pageCommandFor(pressed('Tab'), situationIn('plan'))).toBeNull();
  });

  test('switches with the number of another phase', () => {
    expect(pageCommandFor(pressed('3'), situationIn('explore'))).toEqual({ kind: 'showPhase', phase: 'decide' });
    expect(pageCommandFor(pressed('3'), situationIn('explore', { board: { phase: 'explore', modelStarted: false } }))).toEqual({ kind: 'showPhase', phase: 'plan' });
  });

  test('takes the number of the phase in view and does nothing, so that it does not start finding a balloon', () => {
    expect(pageCommandFor(pressed('1'), situationIn('explore'))).toEqual({ kind: 'doNothing' });
    expect(pageCommandFor(pressed('4'), situationIn('plan'))).toEqual({ kind: 'doNothing' });
  });

  test('leaves the keys to a dialog that asks something, except those for help and going back', () => {
    const keys = ['z', 'Tab', '1', '3', '?', 'Escape'];

    expect(keys.map((key) => pageCommandFor(pressed(key), situationIn('decide', { isAsking: true }))?.kind ?? null)).toEqual([null, null, null, null, 'toggleHelp', 'backOut']);
  });
});
