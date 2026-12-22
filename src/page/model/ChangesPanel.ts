import { htmlElement } from '../markup.ts';
import { changeDifferences } from './ChangeDifferences.ts';
import { changeEntryMarkup } from './ChangeMarkup.ts';
import { renderChildren } from './RenderChildren.ts';
import type { SketchReading } from './SketchReadings.ts';

/** What was said about the open sketch and what Claude made of it, the newest last and in view. */
export class ChangesPanel {
  readonly element:          HTMLElement;
  readonly fieldSlot:        HTMLElement;
  private readonly entries:  HTMLElement;
  private readonly scroller: HTMLElement;
  private shownState = '';

  constructor() {
    this.element = htmlElement('<section class="model-card changes-panel" aria-label="Changes"><header><h2>Changes</h2></header></section>');
    this.scroller = htmlElement('<div class="changes-scroller"></div>');
    this.entries = htmlElement('<ol></ol>');
    this.fieldSlot = htmlElement('<div class="changes-field"></div>');
    this.scroller.append(this.entries);
    this.element.append(this.scroller, this.fieldSlot);
    new ResizeObserver(() => this.showLatest()).observe(this.scroller);
  }

  render({ sketch, parsed }: SketchReading): void {
    const markups = sketch.changes.map((change) => changeEntryMarkup(change, change.state === 'proposed' ? changeDifferences(change, sketch.source, parsed) : []));
    renderChildren(this.entries, markups.length > 0 ? markups : ['<li class="changes-empty">What is said about this sketch lands here.</li>']);
    const latest = sketch.changes.at(-1);
    const state = `${sketch.id} ${latest?.id} ${latest?.state}`;

    if (state === this.shownState) return;
    this.shownState = state;
    this.showLatest();
  }

  private showLatest(): void {
    this.scroller.scrollTop = this.scroller.scrollHeight;
  }
}
