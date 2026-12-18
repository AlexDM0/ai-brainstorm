import { marked } from 'marked';
import type { Board, Research, Review } from '../shared/board.ts';
import { escapeHtml, htmlElement, icon } from './markup.ts';

/**
 * The mark of a separate agent's check. Research and plans are final documents: a check corrects them in place, so the
 * mark says only that the check ran, never what it changed.
 */
export function reviewMark(review: Review | null | undefined, subject = 'checked'): string {
  if (!review) return `<span class="review-mark unchecked">Not ${subject} yet</span>`;

  if (review.state === 'running') return `<span class="review-mark running"><span class="spinner small" aria-hidden="true"></span>Being ${subject} by a separate agent</span>`;

  return `<span class="review-mark done">${icon('check', 12, 2.6)}${subject[0]!.toUpperCase()}${subject.slice(1)} by a separate agent</span>`;
}

/** One research item: the question, a one-line summary, and the full findings and sources behind a disclosure. */
export function researchCard(research: Research, board: Board, open = false): HTMLElement {
  const ideas = research.ideaIds.flatMap((ideaId) => board.ideas.filter((idea) => idea.id === ideaId));
  const running = research.state === 'running';
  const body = research.body ? marked.parse(research.body, { async: false }) : '';

  const sources = research.sources.length
    ? `<ul class="research-sources">${research.sources.map((source) => `<li><a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.title)}</a></li>`).join('')}</ul>`
    : '';

  return htmlElement(`<article class="research-card${running ? ' running' : ''}" data-research="${research.id}">
    <header class="research-header">
      ${running ? '<span class="spinner" aria-hidden="true"></span>' : `<span class="research-mark">${icon('search', 13)}</span>`}
      <span class="decision-number">${research.id}</span>
      <h4>${escapeHtml(research.question)}</h4>
    </header>
    ${running ? '<p class="muted">Claude’s agent is researching this.</p>' : `<p class="research-summary">${escapeHtml(research.summary)}</p>${reviewMark(research.review)}`}
    ${ideas.length ? `<p class="research-ideas">${ideas.map((idea) => `<span class="idea-chip" data-author="${idea.author}">${escapeHtml(idea.label)}</span>`).join('')}</p>` : ''}
    ${!running && (body || sources) ? `<details${open ? ' open' : ''}><summary>Full research</summary><div class="research-body">${body}${sources}</div></details>` : ''}
  </article>`);
}

export function researchForIdea(board: Board, ideaId: string): Research[] {
  return board.research.filter((item) => item.ideaIds.includes(ideaId));
}

/** The badge drawn inside a balloon that has research: a spinner while it runs, a magnifier once it is back. */
export function researchBadge(items: Research[]): string {
  if (items.length === 0) return '';
  const running = items.some((item) => item.state === 'running');

  return `<span class="research-badge${running ? ' running' : ''}" title="Research: ${items.map((item) => item.id).join(', ')}">${icon('search', 11, 2.4)}</span>`;
}

/** A panel on the right that shows research items; it stays open while Claude fills them in. */
export class ResearchPanel {
  private readonly element: HTMLElement;
  private shownIds:         string[] = [];

  constructor() {
    this.element = htmlElement(`<aside class="research-panel" aria-label="Research" hidden></aside>`);
    document.body.append(this.element);
  }

  isOpen(): boolean {
    return !this.element.hidden;
  }

  show(researchIds: string[], board: Board): void {
    this.shownIds = researchIds;
    this.render(board);
  }

  close(): void {
    this.shownIds = [];
    this.element.hidden = true;
  }

  render(board: Board): void {
    if (this.shownIds.length === 0) return;
    const items = this.shownIds.flatMap((researchId) => board.research.filter((item) => item.id === researchId));

    this.element.hidden = items.length === 0;
    this.element.replaceChildren(
      htmlElement(`<header class="research-panel-header"><h2>Research</h2><button type="button" class="close-button" aria-label="Close">${icon('close', 16)}</button></header>`),
      ...items.map((item) => researchCard(item, board, items.length === 1)),
    );
    this.element.querySelector('.close-button')!.addEventListener('click', () => this.close());
  }

  /** The Research section of the holding lists: every item, newest first. Research is asked for in the chat. */
  listSection(board: Board): HTMLElement {
    const section = htmlElement(`<section class="holding-list research-list" aria-label="Research">
      <h2 class="row-grid holding-toggle-static"><span class="research-mark">${icon('search', 13)}</span><span>Research</span><span class="count-text">${board.research.length}</span></h2>
      <ul></ul>
    </section>`);

    const list = section.querySelector('ul')!;

    for (const item of [...board.research].reverse()) {
      const row = htmlElement(`<li><button type="button" class="research-row row-grid">${item.state === 'running' ? '<span class="spinner small" aria-hidden="true"></span>' : `<span class="decision-number">${item.id}</span>`}<span class="row-label">${escapeHtml(item.question)}</span><span></span></button></li>`);

      row.querySelector('button')!.addEventListener('click', () => this.show([item.id], board));
      list.append(row);
    }

    return section;
  }
}
