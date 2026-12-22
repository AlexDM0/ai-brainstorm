import type { Board, Research, ResearchSource, Review } from '../shared/board.ts';
import { focusKeysFor, giveFocusKeys } from './FieldFocus.ts';
import { markdownMarkup } from './MarkdownMarkup.ts';
import { escapeHtml, htmlElement, icon } from './markup.ts';
import type { ResearchDisclosures } from './ResearchDisclosures.ts';
import { AddressUtil } from './utils/AddressUtil.ts';

/**
 * The mark of a separate agent's check. Research and plans are final documents: a check corrects them in place, so the
 * mark says only that the check ran, never what it changed.
 */
export function reviewMark(review: Review | null | undefined, subject = 'checked'): string {
  if (!review) return `<span class="review-mark unchecked">Not ${subject} yet</span>`;

  if (review.state === 'running') return `<span class="review-mark running"><span class="spinner small" aria-hidden="true"></span>Being ${subject} by a separate agent</span>`;

  return `<span class="review-mark done">${icon('check', 12, 2.6)}${subject.charAt(0).toUpperCase()}${subject.slice(1)} by a separate agent</span>`;
}

function sourceMarkup({ title, url }: ResearchSource, focusKey: string): string {
  return AddressUtil.isSafeLink(url) ? `<a href="${escapeHtml(url)}" target="_blank" rel="noreferrer" data-focus-key="${escapeHtml(focusKey)}">${escapeHtml(title)}</a>` : escapeHtml(title);
}

/** One research item: the question, a one-line summary, and the full findings and sources behind a disclosure, which stays as User left it. */
export function researchCard(research: Research, board: Board, disclosures: ResearchDisclosures, isOpenAtFirst = false): HTMLElement {
  const card = htmlElement(researchCardMarkup(research, board, disclosures.isOpen(research.id, isOpenAtFirst)));
  const fullResearch = card.querySelector('details');

  fullResearch?.addEventListener('toggle', () => disclosures.setOpen(research.id, fullResearch.open));
  giveFocusKeys([...card.querySelectorAll<HTMLElement>('.research-body a:not([data-focus-key])')], (link) => `finding ${research.id} ${link.getAttribute('href')}`);

  return card;
}

export function researchCardMarkup(research: Research, board: Board, open = false): string {
  const ideas = research.ideaIds.flatMap((ideaId) => board.ideas.filter((idea) => idea.id === ideaId));
  const running = research.state === 'running';
  const body = research.body ? markdownMarkup(research.body) : '';

  const sourceKeys = focusKeysFor(research.sources.map(({ url }) => `source ${research.id} ${url}`));

  const sources = research.sources.length
    ? `<ul class="research-sources">${research.sources.map((source, index) => `<li>${sourceMarkup(source, sourceKeys[index]!)}</li>`).join('')}</ul>`
    : '';

  return `<article class="research-card${running ? ' running' : ''}" data-research="${escapeHtml(research.id)}">
    <header class="research-header">
      ${running ? '<span class="spinner" aria-hidden="true"></span>' : `<span class="research-mark">${icon('search', 13)}</span>`}
      <span class="decision-number">${escapeHtml(research.id)}</span>
      <h4>${escapeHtml(research.question)}</h4>
    </header>
    ${running ? '<p class="muted">Claude’s agent is researching this.</p>' : `<p class="research-summary">${escapeHtml(research.summary)}</p>${reviewMark(research.review)}`}
    ${ideas.length ? `<p class="research-ideas">${ideas.map((idea) => `<span class="idea-chip" data-author="${escapeHtml(idea.author)}">${escapeHtml(idea.label)}</span>`).join('')}</p>` : ''}
    ${!running && (body || sources) ? `<details${open ? ' open' : ''}><summary data-focus-key="fullResearch ${escapeHtml(research.id)}">Full research</summary><div class="research-body">${body}${sources}</div></details>` : ''}
  </article>`;
}
