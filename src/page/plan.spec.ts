import { describe, expect, test } from 'bun:test';
import { citationPopoverMarkup, commentButtonMarkup, endingMarkup, planDecisionsMarkup, strayCommentsMarkup } from './plan.ts';
import { exampleDecision, exampleOption } from './testing/ExampleDecision.ts';
import { HOSTILE_TEXT, hostileTextIsLive } from './testing/HostileText.ts';

/**
 * The numbers and option keys beside the plan come from the board file, so they are escaped like any other text. Every
 * change of the board builds the buttons again, and one without a focus key of its own loses the focus.
 */

const focusKeysIn = (markup: string) => [...markup.matchAll(/<button [^>]*data-focus-key="([^"]*)"/g)].map(([, focusKey]) => focusKey);

describe('the focus keys of the buttons in Plan', () => {
  test('tell apart the decisions beside the plan, the open one and the ways to end', () => {
    const decided = ['D1', 'D2'].map((id) => exampleDecision(id, { state: 'decided' }));
    const focusKeys = focusKeysIn([planDecisionsMarkup(decided), ...decided.map(citationPopoverMarkup), endingMarkup()].join(''));

    expect(focusKeys).toHaveLength(7);
    expect(new Set(focusKeys).size).toBe(7);
  });

  test('hold the text of a block as text', () => {
    expect(focusKeysIn(commentButtonMarkup('commentOn Costs 1/1'))).toEqual(['commentOn Costs 1/1']);
    expect(hostileTextIsLive(commentButtonMarkup(HOSTILE_TEXT))).toBe(false);
  });
});

describe('the markup beside the plan', () => {
  test('escapes the numbers of settled and open decisions', () => {
    expect(hostileTextIsLive(planDecisionsMarkup([exampleDecision(HOSTILE_TEXT, { state: 'decided' })]))).toBe(false);
    expect(hostileTextIsLive(planDecisionsMarkup([exampleDecision(HOSTILE_TEXT)]))).toBe(false);
  });

  test('escapes the number and the chosen option of a cited decision', () => {
    const decision = exampleDecision(HOSTILE_TEXT, { options: [exampleOption(HOSTILE_TEXT)], answer: { optionKey: HOSTILE_TEXT, text: null } });

    expect(hostileTextIsLive(citationPopoverMarkup(decision))).toBe(false);
  });

  test('shows a comment whose text is gone with that text, and escapes both', () => {
    const comment = { id: 'C1', blockIndex: 0, excerpt: 'Costs', text: 'Too high', revision: 1 };

    expect(strayCommentsMarkup([])).toBe('');
    expect(strayCommentsMarkup([comment])).toContain('Costs');
    expect(strayCommentsMarkup([comment])).toContain('Too high');
    expect(hostileTextIsLive(strayCommentsMarkup([{ ...comment, excerpt: HOSTILE_TEXT, text: HOSTILE_TEXT }]))).toBe(false);
  });
});
