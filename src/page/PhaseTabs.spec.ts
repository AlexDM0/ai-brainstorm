import { describe, expect, test } from 'bun:test';
import { visiblePhases } from './PhaseTabs.ts';

/** The number of a tab is its key, so the optional step shifts the keys of those after it. */

describe('visiblePhases', () => {
  test('leaves out the Model step until it has started', () => {
    expect(visiblePhases(false)).toEqual(['explore', 'decide', 'plan']);
    expect(visiblePhases(true)).toEqual(['explore', 'model', 'decide', 'plan']);
  });
});
