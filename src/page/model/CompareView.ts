import { escapeHtml, htmlElement, icon } from '../markup.ts';
import { codeMarkup } from './CodeMarkup.ts';
import { ModelWording } from './ModelWording.ts';
import { renderChildren } from './RenderChildren.ts';
import type { SketchReading } from './SketchReadings.ts';

/** Every sketch beside the others, to read; opening one goes back to editing. */
export class CompareView {
  readonly element:         HTMLElement;
  private readonly actions: HTMLElement;
  private readonly cards:   HTMLElement;

  constructor() {
    this.element = htmlElement('<div class="compare-view" hidden><header class="compare-header"><h2 class="phase-title">Sketches</h2></header></div>');
    this.actions = htmlElement('<div class="compare-actions"></div>');
    this.cards = htmlElement('<div class="compare-cards"></div>');
    this.element.firstElementChild?.append(this.actions);
    this.element.append(this.cards);
  }

  render(readings: SketchReading[], openSketchName: string, draftAction: string): void {
    renderChildren(this.actions, [
      `<button type="button" class="button" data-action="closeCompare" data-focus-key="closeCompare">Back to ${escapeHtml(openSketchName)}</button>`,
      `<button type="button" class="button" data-action="addSketch" data-focus-key="addSketch">${icon('plus', 14)}New sketch</button>`,
      draftAction,
    ]);
    renderChildren(this.cards, readings.map(cardMarkup));
  }
}

function cardMarkup({ sketch, parsed, errorCount }: SketchReading): string {
  const usedSketchNames = [...new Set(parsed.sketchReferences.flatMap(({ modelToken }) => (modelToken.home ? [modelToken.home.name] : [])))];
  const sketchId = escapeHtml(sketch.id);

  return `<article class="model-card compare-card" aria-label="${escapeHtml(sketch.name)}">
    <header>
      <h3><button type="button" data-action="openSketch" data-sketch="${sketchId}" data-focus-key="sketch ${sketchId}">${escapeHtml(sketch.name)}</button></h3>
      <p><span>${escapeHtml(ModelWording.sketchSummary(parsed.models.length, parsed.openPoints.length, usedSketchNames))}</span>${errorCount > 0 ? `<span class="to-fix">${ModelWording.toFix(errorCount)}</span>` : ''}</p>
    </header>
    <div class="compare-code" tabindex="0" role="group" aria-label="Code of ${escapeHtml(sketch.name)}">${parsed.lines.map((tokens) => `<div class="compare-line">${codeMarkup(tokens)}</div>`).join('')}</div>
  </article>`;
}
