import { beforeEach, describe, expect, test } from 'bun:test';
import type { Assumption } from '../shared/board.ts';
import { AssumptionTicks } from './AssumptionTicks.ts';

/** A confirmed assumption goes into the plan as settled, so one that User unticked may never come back ticked by itself. */

const assume = (text: string, fields: Partial<Assumption> = {}): Assumption => ({ text, reason: '', confirmed: false, pulledOut: false, ...fields });

describe('AssumptionTicks', () => {
  let ticks: AssumptionTicks;

  beforeEach(() => {
    ticks = new AssumptionTicks();
    ticks.follow([assume('One user'), assume('Runs weekly'), assume('In English')]);
    ticks.setTicked(assume('Runs weekly'), false);
  });

  function confirmedAfter(assumptions: Assumption[]): number[] {
    ticks.follow(assumptions);

    return ticks.assumptionsToConfirm(assumptions).map(({ index }) => index);
  }

  test('names what it confirms by position and text, so that the server can tell when the list changed', () => {
    expect(ticks.assumptionsToConfirm([assume('Runs weekly'), assume('One user')])).toEqual([{ index: 1, text: 'One user' }]);
  });

  test('starts with everything ticked, and leaves out what User unticked', () => {
    expect(new AssumptionTicks().assumptionsToConfirm([assume('One user'), assume('Runs weekly')])).toHaveLength(2);
    expect(confirmedAfter([assume('One user'), assume('Runs weekly'), assume('In English')])).toEqual([0, 2]);
  });

  test('confirms one again that User ticked again', () => {
    ticks.setTicked(assume('Runs weekly'), true);

    expect(confirmedAfter([assume('One user'), assume('Runs weekly')])).toEqual([0, 1]);
  });

  test('follows an unticked assumption to another place in the list', () => {
    expect(confirmedAfter([assume('Runs weekly'), assume('New here'), assume('One user')])).toEqual([1, 2]);
  });

  test('leaves a reworded assumption unticked, and what was ticked beside it ticked', () => {
    expect(confirmedAfter([assume('One user'), assume('Runs every week'), assume('In English')])).toEqual([0, 2]);
  });

  test('leaves an unticked assumption unticked when it goes away and comes back', () => {
    expect(confirmedAfter([assume('One user'), assume('In English')])).toEqual([0, 1]);
    expect(confirmedAfter([assume('One user'), assume('Runs weekly'), assume('In English')])).toEqual([0, 2]);
  });

  test('ticks a new assumption that comes after an unticked one went away', () => {
    ticks.follow([assume('One user'), assume('In English')]);

    expect(confirmedAfter([assume('One user'), assume('In English'), assume('Works offline')])).toEqual([0, 1, 2]);
  });

  test('passes over what is confirmed or pulled out', () => {
    expect(confirmedAfter([assume('One user', { confirmed: true }), assume('Runs weekly'), assume('In English', { pulledOut: true })])).toEqual([]);
  });
});
