import { describe, expect, test } from 'bun:test';
import { exampleBoard } from './explore/testing/ExampleBoard.ts';
import { whatComesBeforePlan } from './phaseGate.ts';
import { exampleDecision } from './testing/ExampleDecision.ts';

/** Under the Plan tab the page says what comes first, and that must agree with what Decide shows. */

describe('whatComesBeforePlan', () => {
  test('says that no decision was made only when there is none', () => {
    expect(whatComesBeforePlan(exampleBoard({}), [])).toBe('No decisions have been made yet.');
  });

  test('says that deciding has not started when there are decisions already', () => {
    const decisions = [exampleDecision('D1', { state: 'proposed' })];

    expect(whatComesBeforePlan(exampleBoard({ decisions }), decisions)).toBe('Deciding has not started yet.');
  });

  test('counts the open decisions once deciding has started', () => {
    const decisions = [exampleDecision('D1'), exampleDecision('D2')];

    expect(whatComesBeforePlan(exampleBoard({ decisions, decisionsStarted: true }), decisions)).toBe('2 decisions are still open.');
    expect(whatComesBeforePlan(exampleBoard({ decisions, decisionsStarted: true }), decisions.slice(1))).toBe('1 decision is still open.');
  });
});
