import { htmlElement, icon, partOf } from '../markup.ts';
import { type Search, matchPosition, searchAmong, steppedSearch } from './Search.ts';

interface FindBoxOptions {
  matchesOf(query: string): string[];
  /** Another query, or another match of the same. */
  onSearch(): void;
  onChoose(nodeId: string | undefined): void;
  onClose(): void;
}

/** Finds a balloon while User types; the arrows and Tab step through the matches. */
export class FindBox {
  readonly element = htmlElement(`<div class="find-box" role="search" hidden>${icon('search', 15)}<span class="count"></span></div>`);
  private readonly field = document.createElement('input');
  private readonly count = partOf(this.element, '.count');
  private search:  Search | null = null;
  private matches: string[] = [];

  constructor(private readonly options: FindBoxOptions) {
    this.field.type = 'text';
    this.field.setAttribute('aria-label', 'Find a balloon');
    this.count.before(this.field);

    this.field.addEventListener('input', () => {
      if (!this.search) return;

      if (this.field.value) this.show({ query: this.field.value, matchIndex: 0 });
      else this.close();
    });
    this.field.addEventListener('keydown', (event) => this.handleKey(event));
    this.field.addEventListener('blur', () => {
      // When User goes to another window, the field stays the active one of this page.
      if (this.search && document.activeElement !== this.field) this.close();
    });
  }

  isOpen(): boolean {
    return this.search !== null;
  }

  found(): { matches: string[]; matchIndex: number } | null {
    return this.search && { matches: this.matches, matchIndex: this.search.matchIndex };
  }

  open(firstCharacter: string): void {
    this.search = { query: firstCharacter, matchIndex: 0 };
    this.element.hidden = false;
    this.field.value = firstCharacter;
    this.field.focus();
    this.show(this.search);
  }

  close(): void {
    this.field.value = '';
    this.hide();
    this.options.onClose();
  }

  /** Looks for the same on a graph that changed, and stays at the match it was at. */
  refresh(): void {
    if (!this.search) return;
    const previousMatches = this.matches;
    this.matches = this.options.matchesOf(this.search.query);
    this.search = searchAmong(this.matches, this.search, previousMatches);
    this.count.textContent = matchPosition(this.search, this.matches.length);
  }

  private handleKey(event: KeyboardEvent): void {
    this.refresh();

    if (!this.search) return;

    if (event.key === 'Escape') {
      this.close();
    } else if (event.key === 'Enter') {
      const chosen = this.matches[this.search.matchIndex];
      this.hide();
      this.options.onChoose(chosen);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Tab') {
      this.show(steppedSearch(this.search, event.key === 'ArrowUp' || event.shiftKey ? -1 : 1, this.matches.length));
    } else {
      return;
    }

    event.preventDefault();
  }

  private hide(): void {
    this.search = null;
    this.element.hidden = true;
    this.field.blur();
  }

  private show(search: Search): void {
    this.search = search;
    this.matches = this.options.matchesOf(search.query);
    this.count.textContent = matchPosition(search, this.matches.length);
    this.options.onSearch();
  }
}
