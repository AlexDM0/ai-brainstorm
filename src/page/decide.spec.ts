import { describe, expect, test } from 'bun:test';
import { answerDraftKeys, decisionCardMarkup, decisionRowMarkup, hasUnsentAnswer, optionCard, undecidedMarkup } from './decide.ts';
import { Drafts } from './Drafts.ts';
import { exampleBoard } from './explore/testing/ExampleBoard.ts';
import { exampleDecision, exampleOption } from './testing/ExampleDecision.ts';
import { HOSTILE_AUTHOR, HOSTILE_TEXT, hostileTextIsLive } from './testing/HostileText.ts';

/** Board files are stored text, so the values that look like ours, such as a number, a key or an author, are escaped too. An answer that is not sent keeps its form on the card, or its text is lost. */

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

describe('undecidedMarkup', () => {
  const decisions = [exampleDecision('D1', { state: 'proposed', title: 'Who may see it?' })];

  test('says that there are no decisions only when there are none', () => {
    expect(undecidedMarkup(exampleBoard({}))).toContain('No decisions yet');
    expect(undecidedMarkup(exampleBoard({ decisions }))).not.toContain('No decisions yet');
  });

  test('shows the decisions that are there, with a button to start deciding', () => {
    const markup = undecidedMarkup(exampleBoard({ decisions }));

    expect(markup).toContain('Who may see it?');
    expect(markup).toContain('data-action="start"');
  });

  test('shows them without that button while Claude drafts the list, since Claude can send no list once deciding has started', () => {
    const markup = undecidedMarkup(exampleBoard({ decisions, decisionListRequested: true }));

    expect(markup).toContain('Claude is drafting the decisions');
    expect(markup).toContain('Who may see it?');
    expect(markup).not.toContain('data-action="start"');
  });

  test('escapes the decisions', () => {
    expect(hostileTextIsLive(undecidedMarkup(exampleBoard({ decisions: [exampleDecision(HOSTILE_TEXT)] })))).toBe(false);
  });
});

describe('hasUnsentAnswer', () => {
  test('is true for a typed text or a chosen option, of that decision only', () => {
    const drafts = new Drafts();
    drafts.set(answerDraftKeys('D1').remarkKey, 'Neither');
    drafts.set(answerDraftKeys('D2').choiceKey, 'B');

    expect(['D1', 'D2', 'D3'].map((id) => hasUnsentAnswer(drafts, id))).toEqual([true, true, false]);
  });

  test('is false once User took both back', () => {
    const drafts = new Drafts();
    drafts.set(answerDraftKeys('D1').remarkKey, ' ');
    drafts.set(answerDraftKeys('D1').choiceKey, '');

    expect(hasUnsentAnswer(drafts, 'D1')).toBe(false);
  });
});
