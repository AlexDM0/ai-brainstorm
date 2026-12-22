import { describe, expect, test } from 'bun:test';
import { decisionCardMarkup, decisionRowMarkup, optionCard } from './decide.ts';
import { exampleBoard } from './explore/testing/ExampleBoard.ts';
import { exampleDecision, exampleOption } from './testing/ExampleDecision.ts';
import { HOSTILE_AUTHOR, HOSTILE_TEXT, hostileTextIsLive } from './testing/HostileText.ts';

/** Board files are stored text, so the values that look like ours, such as a number, a key or an author, are escaped too. */

const hostileOption = exampleOption(HOSTILE_TEXT, { author: HOSTILE_AUTHOR, caseFor: HOSTILE_TEXT });

const hostileDecision = exampleDecision(HOSTILE_TEXT, {
  options:           [hostileOption],
  positionOptionKey: HOSTILE_TEXT,
  position:          HOSTILE_TEXT,
  buildsOn:          HOSTILE_TEXT,
  dependsOn:         [HOSTILE_TEXT],
  awaitingRecheck:   HOSTILE_TEXT,
  waitingOn:         HOSTILE_TEXT,
  illustration:      HOSTILE_TEXT,
});

describe('the markup of a decision', () => {
  test('escapes every value of an option, its key and author included', () => {
    expect(hostileTextIsLive(optionCard(hostileDecision, hostileOption))).toBe(false);
  });

  test('escapes the number and the pending note in the list', () => {
    expect(hostileTextIsLive(decisionRowMarkup(hostileDecision))).toBe(false);
  });

  test('escapes every value on the card, and leaves the illustration out of the markup', () => {
    expect(hostileTextIsLive(decisionCardMarkup(exampleBoard({ decisions: [hostileDecision] }), hostileDecision))).toBe(false);
  });

  test('gives the illustration a place on the card', () => {
    const decision = exampleDecision('D1', { illustration: '<svg></svg></div>' });

    expect(decisionCardMarkup(exampleBoard({ decisions: [decision] }), decision)).toContain('<div class="illustration"></div>');
  });
});
