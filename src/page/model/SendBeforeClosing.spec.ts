import { expect, test } from 'bun:test';
import type { Action } from '../../shared/board.ts';
import { ActionRefusedError } from '../api.ts';
import { sendBeforeClosing } from './SendBeforeClosing.ts';

/** Nobody waits for an answer any more, so what cannot land may not keep the rest from landing. */

const editOf = (sketch: string, source: string): Action => ({ type: 'editSketch', sketch, source, basedOn: 1 });
const rename: Action = { type: 'renameSketch', sketch: 'goals', name: 'Aims' };

test('sends the others when the edit of one sketch is refused', () => {
  const landed: Action[] = [];

  sendBeforeClosing([editOf('planning', 'refused'), editOf('goals', 'typed'), rename], async (actions, outlivesPage) => {
    expect(outlivesPage).toBe(true);

    if (actions.some((action) => action.type === 'editSketch' && action.source === 'refused')) throw new ActionRefusedError('older');
    landed.push(...actions);

    return { revision: 2, summaries: [] };
  });

  expect(landed).toEqual(expect.arrayContaining([editOf('goals', 'typed'), rename]));
  expect(landed).toHaveLength(2);
});

test('sends the smallest first, so that one large sketch does not use up what the browser lets through', () => {
  const sent: Action[] = [];

  sendBeforeClosing([editOf('planning', 'long '.repeat(100)), editOf('goals', 'typed')], async (actions) => {
    sent.push(...actions);

    return { revision: 2, summaries: [] };
  });

  expect(sent.map((action) => action.type === 'editSketch' && action.sketch)).toEqual(['goals', 'planning']);
});
