import { modelAt } from '../../lib/model-language/ModelLanguageInterface.ts';
import { escapeHtml, htmlElement, icon } from '../markup.ts';
import { ModelWording } from './ModelWording.ts';
import { renderChildren } from './RenderChildren.ts';
import type { SketchReading } from './SketchReadings.ts';

export interface SketchListContent {
  readings:           SketchReading[];
  openSketchId:       string | null;
  selectedModelName:  string | null;
  decidingHasStarted: boolean;
  draftAction:        string;
}

/** The sketches, with the models of the open one under it. */
export class SketchList {
  readonly element:        HTMLElement;
  private readonly rows:   HTMLElement;
  private readonly footer: HTMLElement;

  constructor() {
    this.element = htmlElement(`<nav class="model-card sketch-list" aria-label="Sketches">
      <header class="sketch-list-header"><h2>Sketches</h2><button type="button" class="link-button" data-action="compare">Compare</button></header>
    </nav>`);
    this.rows = htmlElement('<div class="sketch-rows"></div>');
    this.footer = htmlElement('<div class="sketch-list-footer"></div>');
    this.element.append(this.rows, htmlElement(`<button type="button" class="new-sketch" data-action="addSketch">${icon('plus', 14)}New sketch</button>`), this.footer);
  }

  render({ readings, openSketchId, selectedModelName, decidingHasStarted, draftAction }: SketchListContent): void {
    renderChildren(this.rows, readings.map((reading) => sketchMarkup(reading, reading.sketch.id === openSketchId, selectedModelName)));
    const openPointCount = readings.reduce((total, { parsed }) => total + parsed.openPoints.length, 0);
    renderChildren(this.footer, [`<p>${ModelWording.openPointSummary(openPointCount, decidingHasStarted)}</p>`, draftAction]);
  }
}

function countMarkup(errorCount: number, otherwise: string): string {
  return errorCount > 0 ? `<span class="sketch-count to-fix">${ModelWording.toFix(errorCount)}</span>` : `<span class="sketch-count">${otherwise}</span>`;
}

function sketchMarkup({ sketch, parsed, errorCount }: SketchReading, isOpen: boolean, selectedModelName: string | null): string {
  const sketchId = escapeHtml(sketch.id);

  const models = parsed.models.map((model) => {
    const errorsInModel = parsed.issues.filter((issue) => issue.level === 'error' && modelAt(parsed.models, issue.line, issue.start) === model).length;
    const name = escapeHtml(model.name);

    return `<li><button type="button" class="model-row${model.name === selectedModelName ? ' selected' : ''}" data-action="showModel" data-model="${name}" data-focus-key="model ${name}"><span class="model-row-name">${name}</span>${countMarkup(errorsInModel, ModelWording.count(model.fieldCount, 'field'))}</button></li>`;
  });

  return `<div class="sketch-entry">
    <button type="button" class="sketch-row${isOpen ? ' open' : ''}" aria-expanded="${isOpen}" data-action="openSketch" data-sketch="${sketchId}" data-focus-key="sketch ${sketchId}"><span class="sketch-row-name">${escapeHtml(sketch.name)}</span>${countMarkup(errorCount, ModelWording.count(parsed.models.length, 'model'))}</button>
    ${isOpen && models.length > 0 ? `<ul>${models.join('')}</ul>` : ''}
  </div>`;
}
