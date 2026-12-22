import { type Board, type Idea, possibilitiesLimit } from '../../shared/board.ts';
import { escapeHtml, htmlElement } from '../markup.ts';

interface PossibilitiesRowOptions {
  container: HTMLElement;
  onPullIn(idea: Idea): void;
  onRank(ideaIds: string[]): void;
}

export function possibilitiesInOrder(board: Board): Idea[] {
  return board.ideas.filter((idea) => idea.place === 'arrived').sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
}

/** Gives the moved one the place of the one it was dropped on, which makes room towards where the moved one came from. */
export function rankingAfterDrop(ideaIds: string[], movedId: string, targetId: string): string[] {
  if (!ideaIds.includes(movedId)) return ideaIds;

  const others = ideaIds.filter((ideaId) => ideaId !== movedId);
  const place = ideaIds.indexOf(targetId);

  return [...others.slice(0, place), movedId, ...others.slice(place)];
}

export function pillMarkup(idea: Idea, rank: number): string {
  return `<button type="button" class="arrival" draggable="true" data-author="${escapeHtml(idea.author)}" data-idea-id="${escapeHtml(idea.id)}"><span class="rank">${rank}</span>${escapeHtml(idea.label)}</button>`;
}

/**
 * The possibilities row: up to ten ideas said but not yet on the graph, ranked from the left. Claude ranks them; User
 * drags one to reorder, clicks it (or hovers and presses T) to pull it in, or presses D to drop it.
 */
export class PossibilitiesRow {
  /** Outlives a render: a change from Claude can come in while User drags. */
  private draggedId: string | null = null;

  constructor(private readonly options: PossibilitiesRowOptions) {}

  render(board: Board, hoveredId: string | null): void {
    const { container } = this.options;
    const possibilities = possibilitiesInOrder(board);
    const ideaIds = possibilities.map((idea) => idea.id);

    const onDrop = (target: Idea) => {
      const movedId = this.draggedId;
      // A pill that a render replaced during the drag gets no `dragend`.
      this.draggedId = null;

      if (movedId && movedId !== target.id && ideaIds.includes(movedId)) this.options.onRank(rankingAfterDrop(ideaIds, movedId, target.id));
    };

    container.hidden = possibilities.length === 0;
    container.replaceChildren(
      htmlElement(`<h2>Possibilities <span class="count-text">${possibilities.length} / ${possibilitiesLimit}</span></h2>`),
      ...possibilities.map((idea, index) => {
        const pill = this.pill(idea, index + 1);
        pill.addEventListener('dragover', () => pill.classList.toggle('drop-after', ideaIds.indexOf(this.draggedId ?? idea.id) < index));
        pill.addEventListener('drop', () => onDrop(idea));

        return pill;
      }),
    );
    this.showHovered(hoveredId);
  }

  showHovered(ideaId: string | null): void {
    for (const pill of this.options.container.querySelectorAll<HTMLElement>('.arrival')) pill.classList.toggle('hovered', pill.dataset.ideaId === ideaId);
  }

  private pill(idea: Idea, rank: number): HTMLElement {
    const pill = htmlElement(pillMarkup(idea, rank));

    pill.title = 'Click or T pulls it onto the graph, D drops it; drag to reorder';
    pill.addEventListener('click', () => this.options.onPullIn(idea));
    pill.addEventListener('dragstart', (event) => {
      this.draggedId = idea.id;
      event.dataTransfer?.setData('text/plain', idea.id);
      pill.classList.add('dragging');
    });
    pill.addEventListener('dragend', () => {
      this.draggedId = null;
      pill.classList.remove('dragging');
    });
    pill.addEventListener('dragover', (event) => {
      event.preventDefault();
      pill.classList.add('drop-target');
    });
    pill.addEventListener('dragleave', () => pill.classList.remove('drop-target'));
    pill.addEventListener('drop', (event) => {
      event.preventDefault();
      pill.classList.remove('drop-target');
    });

    return pill;
  }
}
