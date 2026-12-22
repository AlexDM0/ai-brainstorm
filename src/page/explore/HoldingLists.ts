import { type Board, type HoldingPlace, type Idea, holdingPlaces, placeTitles } from '../../shared/board.ts';
import { authorDot, escapeHtml, htmlElement, icon, keyCap, partOf } from '../markup.ts';

export interface HeldContent {
  board:        Board;
  hoveredRowId: string | null;
  freshIdeaIds: string[];
  /** The lists that something went into a moment ago. */
  risenPlaces:  HoldingPlace[];
}

interface HoldingListsOptions {
  container: HTMLElement;
  /** None before the first board. */
  content(): HeldContent | null;
  /** Research is listed here and shown elsewhere. */
  researchSection(board: Board): HTMLElement;
  /** A list opened or folded, and rows came or went with it. */
  onToggle(): void;
  onRestore(idea: Idea): void;
}

export function ideasHeldIn(place: HoldingPlace, board: Board): Idea[] {
  return board.ideas.filter((idea) => idea.place === place).sort((a, b) => a.revision - b.revision);
}

/** What left the graph: folded to its counts in the corner, or open as one list per place. */
export class HoldingLists {
  private isOpen = false;
  private readonly foldedPlaces = new Set<HoldingPlace>();

  constructor(private readonly options: HoldingListsOptions) {}

  toggle(opens = !this.isOpen): void {
    this.isOpen = opens;
    this.options.onToggle();
  }

  render(): void {
    const { container, researchSection } = this.options;
    const content = this.options.content();

    if (!content) return;
    container.classList.toggle('open', this.isOpen);

    if (this.isOpen) container.replaceChildren(this.closeButton(), researchSection(content.board), ...holdingPlaces.map((place) => this.list(place, content)));
    else container.replaceChildren(this.summary(content));
  }

  showHovered(ideaId: string | null): void {
    for (const row of this.options.container.querySelectorAll<HTMLElement>('.holding-row')) row.classList.toggle('hovered', row.dataset.ideaId === ideaId);
  }

  private summary({ board, risenPlaces }: HeldContent): HTMLElement {
    const counts = holdingPlaces.map((place) => `<span class="summary-item${risenPlaces.includes(place) ? ' risen' : ''}">${placeTitles[place]} <span class="count-text">${ideasHeldIn(place, board).length}</span></span>`);
    const spinner = board.research.some((item) => item.state === 'running') ? '<span class="spinner small" aria-hidden="true"></span>' : '';
    const element = htmlElement(`<button type="button" class="holding-summary" aria-expanded="false">${counts.join('')}<span class="summary-item">Research <span class="count-text">${board.research.length}</span>${spinner}</span>${icon('chevronDown', 14)}</button>`);
    element.addEventListener('click', () => this.toggle(true));

    return element;
  }

  private closeButton(): HTMLElement {
    const element = htmlElement(`<button type="button" class="holding-close" aria-label="Fold the lists">${icon('chevronUp', 14)}</button>`);
    element.addEventListener('click', () => this.toggle(false));

    return element;
  }

  private list(place: HoldingPlace, content: HeldContent): HTMLElement {
    const ideas = ideasHeldIn(place, content.board);
    const isFolded = this.foldedPlaces.has(place);
    const rise = content.risenPlaces.includes(place) ? `<span class="count-up">${icon('arrowUp', 12)}</span>` : '';

    const section = htmlElement(`<section class="holding-list" aria-label="${placeTitles[place]}">
      <h2><button type="button" class="holding-toggle row-grid" aria-expanded="${!isFolded}">${icon(isFolded ? 'chevronRight' : 'chevronDown', 14)}<span>${placeTitles[place]}</span><span class="count-area">${rise}<span class="count-text">${ideas.length}</span></span></button></h2>
      <ul></ul>
    </section>`);

    partOf(section, '.holding-toggle').addEventListener('click', () => {
      if (isFolded) this.foldedPlaces.delete(place);
      else this.foldedPlaces.add(place);
      this.options.onToggle();
    });

    if (!isFolded) partOf(section, 'ul').append(...ideas.map((idea) => this.row(idea, content)));

    return section;
  }

  private row(idea: Idea, { hoveredRowId, freshIdeaIds }: HeldContent): HTMLElement {
    const row = htmlElement(`<li class="holding-row row-grid" data-idea-id="${escapeHtml(idea.id)}">${authorDot(idea.author)}<span class="row-label">${escapeHtml(idea.label)}</span><button type="button" class="restore-button">${icon('undo', 13)}Restore ${keyCap('R')}</button></li>`);
    row.classList.toggle('hovered', hoveredRowId === idea.id);
    row.classList.toggle('fresh', freshIdeaIds.includes(idea.id));
    partOf(row, '.restore-button').addEventListener('click', () => this.options.onRestore(idea));

    return row;
  }
}
