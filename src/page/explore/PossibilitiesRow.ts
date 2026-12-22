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

/** Puts the moved one before the one it was dropped on. */
export function rankingAfterDrop(ideaIds: string[], movedId: string, targetId: string): string[] {
  return ideaIds.flatMap((ideaId) => {
    if (ideaId === targetId) return [movedId, targetId];

    return ideaId === movedId ? [] : [ideaId];
  });
}

/**
 * The possibilities row: up to ten ideas said but not yet on the graph, ranked from the left. Claude ranks them; User
 * drags one to reorder, clicks it (or hovers and presses T) to pull it in, or presses D to drop it.
 */
export class PossibilitiesRow {
  constructor(private readonly options: PossibilitiesRowOptions) {}

  render(board: Board, hoveredId: string | null): void {
    const { container } = this.options;
    const possibilities = possibilitiesInOrder(board);
    let draggedId: string | null = null;

    const onDrop = (target: Idea, event: DragEvent) => {
      const movedId = draggedId ?? event.dataTransfer?.getData('text/plain');

      if (movedId && movedId !== target.id) this.options.onRank(rankingAfterDrop(possibilities.map((idea) => idea.id), movedId, target.id));
    };

    container.hidden = possibilities.length === 0;
    container.replaceChildren(
      htmlElement(`<h2>Possibilities <span class="count-text">${possibilities.length} / ${possibilitiesLimit}</span></h2>`),
      ...possibilities.map((idea, index) => {
        const pill = this.pill(idea, index + 1);
        pill.addEventListener('dragstart', () => (draggedId = idea.id));
        pill.addEventListener('drop', (event) => onDrop(idea, event));

        return pill;
      }),
    );
    this.showHovered(hoveredId);
  }

  showHovered(ideaId: string | null): void {
    for (const pill of this.options.container.querySelectorAll<HTMLElement>('.arrival')) pill.classList.toggle('hovered', pill.dataset.ideaId === ideaId);
  }

  private pill(idea: Idea, rank: number): HTMLElement {
    const pill = htmlElement(`<button type="button" class="arrival" draggable="true" data-author="${idea.author}" data-idea-id="${escapeHtml(idea.id)}"><span class="rank">${rank}</span>${escapeHtml(idea.label)}</button>`);

    pill.title = 'Click or T pulls it onto the graph, D drops it; drag to reorder';
    pill.addEventListener('click', () => this.options.onPullIn(idea));
    pill.addEventListener('dragstart', (event) => {
      event.dataTransfer?.setData('text/plain', idea.id);
      pill.classList.add('dragging');
    });
    pill.addEventListener('dragend', () => pill.classList.remove('dragging'));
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
