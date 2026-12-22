import { describe, expect, test } from 'bun:test';
import { citationPopoverMarkup, planDecisionsMarkup, strayCommentsMarkup } from './plan.ts';
import { exampleDecision, exampleOption } from './testing/ExampleDecision.ts';
import { HOSTILE_TEXT, hostileTextIsLive } from './testing/HostileText.ts';

/** The numbers and option keys beside the plan come from the board file, so they are escaped like any other text. */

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
