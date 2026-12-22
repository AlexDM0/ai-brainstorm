import type { Decision, Research } from '../shared/board.ts';
import { markdownMarkup } from './MarkdownMarkup.ts';
import { icon } from './markup.ts';

/**
 * The plan's markdown as markup, with `#D3` and `#R1` in the running text as buttons that open the decision or research,
 * and `[Proposed]` and `[Open]` as marks.
 */
export function citedPlanMarkup(markdown: string, decisions: Decision[], research: Research[]): string {
  const knownDecisions = new Set(decisions.map((decision) => decision.id));
  const knownResearch = new Set(research.map((item) => item.id));

  return markdownMarkup(markdown, (escapedText) =>
    escapedText
      .replace(/#(R\d+)\b/g, (match, identifier: string) =>
        knownResearch.has(identifier) ? `<button type="button" class="citation research-citation" data-research="${identifier}">${icon('search', 11)}${identifier}</button>` : match,
      )
      .replace(/#(D\d+[a-z]?)\b/g, (match, identifier: string) =>
        knownDecisions.has(identifier) ? `<button type="button" class="citation" data-decision="${identifier}">#${identifier}</button>` : match,
      )
      .replace(/\[(Proposed|Open)\]/g, (_match, word: string) => `<span class="plan-mark ${word.toLowerCase()}">${word}</span>`),
  );
}
