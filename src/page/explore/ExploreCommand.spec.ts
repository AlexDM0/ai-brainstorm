import { describe, expect, test } from 'bun:test';
import { type KeySituation, exploreCommandFor } from './ExploreCommand.ts';
import { exampleIdea } from './testing/ExampleBoard.ts';

/** One letter means different things by what is under the pointer, and a wrong turn removes an idea. */

const cost = exampleIdea('cost');
const proposed = exampleIdea('cost', { proposedCutReason: 'It is covered.' });
const clustered = exampleIdea('cost', { clusterId: 'money' });

function press(key: string, situation: Partial<KeySituation> = {}) {
  return exploreCommandFor(key, { isAskingAboutCut: false, buttonHasFocus: false, hoveredNodeId: null, hoveredIdea: undefined, hoveredArrival: undefined, hoveredRow: undefined, selectedNodeIds: [], ...situation });
}

const onCost = { hoveredNodeId: 'cost', hoveredIdea: cost };

describe('exploreCommandFor', () => {
  test('hears only Enter while it asks about a cut', () => {
    expect(press('Enter', { ...onCost, isAskingAboutCut: true })).toEqual({ kind: 'confirmCut' });
    expect(['x', 'z', 'd', 'w'].map((key) => press(key, { ...onCost, isAskingAboutCut: true }))).toEqual([null, null, null, null]);
  });

  test('leaves Enter to the focused button, such as the Keep of that question', () => {
    expect(press('Enter', { ...onCost, isAskingAboutCut: true, buttonHasFocus: true })).toBeNull();
    expect(press('Enter', { hoveredArrival: cost, buttonHasFocus: true })).toBeNull();
    expect(press('t', { hoveredArrival: cost, buttonHasFocus: true })).toEqual({ kind: 'pullIn', idea: cost });
  });

  test('asks before it cuts a balloon, in either case of the letter', () => {
    expect(press('d', onCost)).toEqual({ kind: 'cut', idea: cost, to: 'outOfScope' });
    expect(press('A', onCost)).toEqual({ kind: 'cut', idea: cost, to: 'parked' });
  });

  test('answers a cut that Claude proposes', () => {
    const onProposed = { hoveredNodeId: 'cost', hoveredIdea: proposed };

    expect(press('d', onProposed)).toEqual({ kind: 'answerProposedCut', idea: proposed, accepts: true });
    expect(press('v', onProposed)).toEqual({ kind: 'answerProposedCut', idea: proposed, accepts: false });
    expect(press('v', onCost)).toBeNull();
  });

  test('folds from a member and opens from the folded balloon', () => {
    expect(press('f', { hoveredNodeId: 'cost', hoveredIdea: clustered })).toEqual({ kind: 'fold', clusterId: 'money', folded: true });
    expect(press('f', { hoveredNodeId: 'cluster:money' })).toEqual({ kind: 'fold', clusterId: 'money', folded: false });
    expect(press('f', { hoveredNodeId: 'research:R1' })).toBeNull();
    expect(press('f', onCost)).toBeNull();
  });

  test('merges the hovered balloon into the one selected, or the two selected', () => {
    expect(press('g', { ...onCost, selectedNodeIds: ['time'] })).toEqual({ kind: 'merge', nodeIds: ['time', 'cost'] });
    expect(press('g', { ...onCost, selectedNodeIds: ['cost'] })).toBeNull();
    expect(press('g', { selectedNodeIds: ['time', 'cost'] })).toEqual({ kind: 'merge', nodeIds: ['time', 'cost'] });
  });

  test('moves a possibility at once, since nothing builds on it yet', () => {
    expect(press('d', { hoveredArrival: cost })).toEqual({ kind: 'move', idea: cost, to: 'outOfScope' });
    expect(['t', 'Enter'].map((key) => press(key, { hoveredArrival: cost })?.kind)).toEqual(['pullIn', 'pullIn']);
  });

  test('restores a row with R', () => {
    expect(press('r', { hoveredRow: cost })).toEqual({ kind: 'restore', idea: cost });
  });

  test('keeps the view and the lists still while a balloon is hovered', () => {
    expect([press('w')?.kind, press('q')?.kind]).toEqual(['fitToView', 'toggleLists']);
    expect([press('w', onCost), press('q', onCost)]).toEqual([null, null]);
  });

  test('undoes and zooms wherever the pointer is', () => {
    expect(['z', '+', '=', '-'].map((key) => press(key, onCost)?.kind)).toEqual(['undo', 'zoomIn', 'zoomIn', 'zoomOut']);
  });

  test('finds with any other character, as typed, when no balloon is hovered', () => {
    expect(press('R')).toEqual({ kind: 'find', firstCharacter: 'R' });
    expect([press(' '), press('ArrowDown'), press('Enter'), press('r', onCost)]).toEqual([null, null, null, null]);
  });
});
