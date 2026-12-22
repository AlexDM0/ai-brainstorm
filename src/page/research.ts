import type { Board } from '../shared/board.ts';
import { renderAroundFocus } from './FieldFocus.ts';
import { escapeHtml, htmlElement, icon } from './markup.ts';
import { researchCard } from './ResearchCard.ts';
import { ResearchDisclosures } from './ResearchDisclosures.ts';

/** A panel on the right that shows research items; it stays open while Claude fills them in. */
export class ResearchPanel {
  private readonly element: HTMLElement;
  private readonly disclosures = new ResearchDisclosures();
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
    this.disclosures.forget();
    this.render(board);
  }

  close(): void {
    this.shownIds = [];
    this.element.hidden = true;
  }

  render(board: Board): void {
    if (this.shownIds.length > 0) renderAroundFocus(this.element, () => this.showItems(board));
  }

  private showItems(board: Board): void {
    const items = this.shownIds.flatMap((researchId) => board.research.filter((item) => item.id === researchId));

    this.element.hidden = items.length === 0;
    this.element.replaceChildren(
      htmlElement(`<header class="research-panel-header"><h2>Research</h2><button type="button" class="close-button" data-focus-key="closeResearch" aria-label="Close">${icon('close', 16)}</button></header>`),
      ...items.map((item) => researchCard(item, board, this.disclosures, items.length === 1)),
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
      const row = htmlElement(`<li><button type="button" class="research-row row-grid">${item.state === 'running' ? '<span class="spinner small" aria-hidden="true"></span>' : `<span class="decision-number">${escapeHtml(item.id)}</span>`}<span class="row-label">${escapeHtml(item.question)}</span><span></span></button></li>`);

      row.querySelector('button')!.addEventListener('click', () => this.show([item.id], board));
      list.append(row);
    }

    return section;
  }
}
