import { describe, expect, test } from 'bun:test';
import { emptyBoard } from '../shared/board.ts';
import { focusedDecision } from './FocusedDecision.ts';

/** The focus names a decision by id; one that was removed since leaves nothing in focus. */

describe('focusedDecision', () => {
  test('is none when the board has no such decision', () => {
    expect(focusedDecision(emptyBoard('Example topic'))).toBeUndefined();
    expect(focusedDecision({ ...emptyBoard('Example topic'), focusDecisionId: 'D9' })).toBeUndefined();
  });
});
