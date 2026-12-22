import { describe, expect, test } from 'bun:test';
import { exampleResearch } from './explore/testing/ExampleBoard.ts';
import { citedPlanMarkup } from './PlanCitations.ts';
import { exampleDecision } from './testing/ExampleDecision.ts';

/** What matters: a citation is made in running text only, so an address or a code block that holds `#D1` stays whole. */

const planMarkup = (markdown: string) => citedPlanMarkup(markdown, [exampleDecision('D1')], [exampleResearch('R1')]);

const CITED_DECISION = '<button type="button" class="citation" data-decision="D1">#D1</button>';

describe('citedPlanMarkup', () => {
  test('makes #D1 in a paragraph, a heading, a list and a table a button', () => {
    for (const markdown of ['As in #D1.', '## Storage #D1', '- **so** #D1', '| a |\n| --- |\n| #D1 |']) expect(planMarkup(markdown)).toContain(CITED_DECISION);
  });

  test('makes #R1 a button that opens the research', () => {
    expect(planMarkup('Measured #R1')).toContain('data-research="R1"');
  });

  test('leaves a link whose address or text holds #D1 a whole link', () => {
    expect(planMarkup('[spec](https://e.org/a#D1)')).toBe('<p><a href="https://e.org/a#D1">spec</a></p>\n');
    expect(planMarkup('https://e.org/a#D1')).toBe('<p><a href="https://e.org/a#D1">https://e.org/a#D1</a></p>\n');
    expect(planMarkup('[see *#D1*](https://e.org "#D1")')).toBe('<p><a href="https://e.org" title="#D1">see <em>#D1</em></a></p>\n');
  });

  test('leaves the text of code as it is', () => {
    expect(planMarkup('```\ncolour: #D1 [Open]\n```')).toBe('<pre><code>colour: #D1 [Open]\n</code></pre>\n');
    expect(planMarkup('`#D1`')).toBe('<p><code>#D1</code></p>\n');
  });

  test('leaves a number that is not on the board as text', () => {
    expect(planMarkup('#D9 #R9')).toBe('<p>#D9 #R9</p>\n');
  });

  test('marks what is proposed or open', () => {
    expect(planMarkup('[Proposed] and [Open]')).toBe('<p><span class="plan-mark proposed">Proposed</span> and <span class="plan-mark open">Open</span></p>\n');
  });
});
