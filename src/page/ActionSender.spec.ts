import { describe, expect, test } from 'bun:test';
import { undoOutcome } from './ActionSender.ts';

/** An undo in a sketch can take back less than User expects, and then the toast is the only place that says so. */

describe('undoOutcome', () => {
  test('is short when everything was taken back', () => {
    expect(undoOutcome({ undone: true, keptIn: [], summaries: ['undid: pinned "Cost"'] })).toBe('Undone');
  });

  test('names the sketches where something stayed', () => {
    expect(undoOutcome({ undone: true, keptIn: ['Loop', 'Report'], summaries: [] })).toBe('Undone, except what changed since in Loop, Report');
  });

  test('gives the reason as a sentence when nothing was', () => {
    expect(undoOutcome({ undone: false, keptIn: ['Loop'], summaries: ['could not undo, because "Loop" changed since'] })).toBe('Could not undo, because "Loop" changed since');
  });
});
