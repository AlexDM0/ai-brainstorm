import { describe, expect, test } from 'bun:test';
import { exampleBoard } from './explore/testing/ExampleBoard.ts';
import { goToPlan } from './GoToPlan.ts';

/** Each request wakes Claude, and a second one would start the plan again. */

const showPlan = { type: 'setPhase', phase: 'plan' } as const;

describe('goToPlan', () => {
  test('asks for a plan when there is none', () => {
    expect(goToPlan(exampleBoard({}))).toEqual({ type: 'requestPlan' });
  });

  test('only shows the plan that is there', () => {
    expect(goToPlan(exampleBoard({ plan: { markdown: '# Plan', updatedNote: null, revision: 1 } }))).toEqual(showPlan);
  });

  test('does not ask again while Claude writes the plan, asked for on the page or in the chat', () => {
    expect(goToPlan(exampleBoard({ planRequested: true }))).toEqual(showPlan);
    expect(goToPlan(exampleBoard({ planProgress: 'Writing: the goal' }))).toEqual(showPlan);
  });
});
