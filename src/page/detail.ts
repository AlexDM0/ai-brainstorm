import type { Board, Idea, LinkKind } from '../shared/board.ts';
import { type OpenDetail, type Side, type Span, detailSide } from './DetailPlacement.ts';
import { renderAroundFocus } from './FieldFocus.ts';
import { escapeHtml, htmlElement, icon } from './markup.ts';
import { researchCard } from './ResearchCard.ts';
import { ResearchDisclosures } from './ResearchDisclosures.ts';

const outgoing: Record<LinkKind, string> = { buildsOn: 'Builds on', pullsAgainst: 'Pulls against', alternativeTo: 'An alternative to' };
const incoming: Record<LinkKind, string> = { buildsOn: 'Built on by', pullsAgainst: 'Pulls against', alternativeTo: 'An alternative to' };

/**
 * The detail area of one balloon: the sentence it came from, its relations in words, Claude's reason for its own
 * ideas, and the research about it. It follows the board live while open.
 */
export class DetailPanel {
  private readonly element: HTMLElement;
  private readonly disclosures = new ResearchDisclosures();
  private ideaId:           string | null = null;
  private side:             Side = 'right';

  constructor(private readonly onClose: () => void) {
    this.element = htmlElement(`<aside class="research-panel detail-panel" aria-label="Detail" hidden></aside>`);
    document.body.append(this.element);
  }

  isOpen(): boolean {
    return !this.element.hidden;
  }

  /** What it tells of, and the part of the window that it covers. */
  whatIsOpen(): OpenDetail | null {
    if (this.ideaId === null || this.element.hidden) return null;
    const { left, right } = this.element.getBoundingClientRect();

    return { ideaId: this.ideaId, left, right };
  }

  /** Opens beside the balloon, and stays at that side: it would jump if it followed a balloon that moves. */
  show(ideaId: string, board: Board, balloon: Span | null): void {
    this.placeAt(this.isOpen() ? this.side : 'right');
    this.ideaId = ideaId;
    this.render(board);

    if (balloon) this.placeAt(detailSide(balloon, this.spanOnRight(), window.innerWidth, this.side));
  }

  close(): void {
    if (this.ideaId === null) return;
    this.ideaId = null;
    this.element.hidden = true;
    this.onClose();
  }

  render(board: Board): void {
    const idea = board.ideas.find((candidate) => candidate.id === this.ideaId);

    if (!idea || idea.place !== 'board') {
      this.close();

      return;
    }

    renderAroundFocus(this.element, () => this.showIdea(idea, board));
  }

  private showIdea(idea: Idea, board: Board): void {
    const cluster = board.clusters.find((candidate) => candidate.id === idea.clusterId);
    const research = board.research.filter((item) => item.ideaIds.includes(idea.id));

    this.element.hidden = false;
    this.element.replaceChildren(
      htmlElement(`<header class="research-panel-header"><h2>${escapeHtml(idea.label)}</h2><button type="button" class="close-button" data-focus-key="closeDetail" aria-label="Close">${icon('close', 16)}</button></header>`),
      htmlElement(`<p class="detail-meta"><span class="idea-chip" data-author="${escapeHtml(idea.author)}">${idea.author === 'owner' ? 'Your idea' : 'Claude’s idea'}</span>${cluster ? `<span class="kind-chip">${escapeHtml(cluster.label)}</span>` : ''}${idea.previousLabel ? `<span class="muted">was “${escapeHtml(idea.previousLabel)}”</span>` : ''}</p>`),
    );

    if (idea.source) this.element.append(htmlElement(`<blockquote class="detail-source">${escapeHtml(idea.source)}</blockquote>`));

    if (idea.author === 'claude' && idea.reason) {
      this.element.append(htmlElement(`<section class="claude-callout"><div class="claude-heading"><span class="author-dot" data-author="claude"></span>Why Claude raised it</div><p>${escapeHtml(idea.reason)}</p></section>`));
    }

    const relations = relationsInWords(idea, board);

    if (relations) this.element.append(htmlElement(`<section class="detail-relations"><h3>Relations</h3>${relations}</section>`));

    if (research.length) {
      this.element.append(htmlElement(`<h3 class="card-section-title">${icon('search', 12)} Research</h3>`), ...research.map((item) => researchCard(item, board, this.disclosures)));
    }

    if (!idea.source && !relations && !research.length) this.element.append(htmlElement(`<p class="muted">Nothing more is known about this idea yet.</p>`));
    this.element.querySelector('.close-button')!.addEventListener('click', () => this.close());
  }

  private placeAt(side: Side): void {
    this.side = side;
    this.element.classList.toggle('on-left', side === 'left');
  }

  private spanOnRight(): Span {
    const { left, right } = this.element.getBoundingClientRect();

    return this.side === 'right' ? { left, right } : { left: window.innerWidth - right, right: window.innerWidth - left };
  }
}

function relationsInWords(idea: Idea, board: Board): string {
  const labelOf = (ideaId: string) => board.ideas.find((candidate) => candidate.id === ideaId)?.label ?? ideaId;
  const lines = new Map<string, string[]>();
  const add = (words: string, label: string) => lines.set(words, [...(lines.get(words) ?? []), label]);

  for (const link of board.links) {
    if (link.from === idea.id) add(outgoing[link.kind], labelOf(link.to));
    else if (link.to === idea.id) add(incoming[link.kind], labelOf(link.from));
  }

  if (lines.size === 0) return '';

  return `<dl>${[...lines].map(([words, labels]) => `<dt>${words}</dt><dd>${labels.map(escapeHtml).join(', ')}</dd>`).join('')}</dl>`;
}
