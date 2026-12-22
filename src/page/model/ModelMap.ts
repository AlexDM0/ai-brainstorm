import { escapeHtml, htmlElement, icon } from '../markup.ts';
import { codeMarkup } from './CodeMarkup.ts';
import { type MapCard, type MapLayout, layoutMap } from './MapLayout.ts';
import type { MarkedLine } from './MarkedLines.ts';
import { renderChildren } from './RenderChildren.ts';
import { type SketchReading, outsideReferencesTo } from './SketchReadings.ts';

const ZOOM_STEP = 1.2;
const SMALLEST_ZOOM = 0.4;
const LARGEST_ZOOM = 2;
const SMALLEST_FIT = 0.5;

/** The models of the open sketch as cards with lines between them, and what other sketches have to do with them. */
export class ModelMap {
  readonly element:          HTMLElement;
  private readonly canvas:   HTMLElement;
  private readonly world:    HTMLElement;
  private readonly links:    SVGSVGElement;
  private readonly cards:    HTMLElement;
  private readonly actions:  HTMLElement;
  private readonly scroller: HTMLElement;
  private layout:            MapLayout = { cards: [], paths: [], width: 0, height: 0 };
  /** Null while the map fits itself to the room it has. */
  private chosenZoom:        number | null = null;

  constructor() {
    this.element = htmlElement('<div class="model-map" hidden></div>');
    this.scroller = htmlElement('<div class="map-scroller"></div>');
    this.canvas = htmlElement('<div class="map-canvas"></div>');
    this.world = htmlElement('<div class="map-world"></div>');
    this.links = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.links.classList.add('map-links');
    this.links.setAttribute('aria-hidden', 'true');
    this.cards = htmlElement('<div></div>');
    this.actions = htmlElement('<div class="map-actions"></div>');
    this.world.append(this.links, this.cards);
    this.canvas.append(this.world);
    this.scroller.append(this.canvas);

    const zoomControls = htmlElement(`<div class="zoom-controls" role="group" aria-label="Zoom">
      <button type="button" data-zoom="out" aria-label="Zoom out">${icon('minus', 15)}</button>
      <button type="button" data-zoom="fit" aria-label="Fit the map">${icon('fit', 15)}</button>
      <button type="button" data-zoom="in" aria-label="Zoom in">${icon('plus', 15)}</button>
    </div>`);

    zoomControls.querySelector('[data-zoom="out"]')?.addEventListener('click', () => this.zoomTo(this.zoom() / ZOOM_STEP));
    zoomControls.querySelector('[data-zoom="fit"]')?.addEventListener('click', () => this.zoomToFit());
    zoomControls.querySelector('[data-zoom="in"]')?.addEventListener('click', () => this.zoomTo(this.zoom() * ZOOM_STEP));
    this.element.append(this.scroller, this.actions, zoomControls);
    new ResizeObserver(() => this.applyZoom()).observe(this.scroller);
  }

  render(reading: SketchReading, readings: SketchReading[], lines: MarkedLine[], selectedModelName: string | null): void {
    this.layout = layoutMap(reading.parsed, outsideReferencesTo(reading.sketch.id, readings));
    renderChildren(this.cards, this.layout.cards.map((card) => cardMarkup(card, lines, card.guest === null && card.name === selectedModelName)));
    this.links.setAttribute('width', String(this.layout.width));
    this.links.setAttribute('height', String(this.layout.height));
    this.links.innerHTML = this.layout.paths.map((path) => `<path d="${escapeHtml(path)}" />`).join('');
    renderChildren(this.actions, [
      `<button type="button" class="button" data-action="addModel" data-focus-key="addModel">${icon('plus', 14)}New model</button>`,
      ...(selectedModelName ? [`<button type="button" class="button" data-action="editModel" data-model="${escapeHtml(selectedModelName)}" data-focus-key="editModel">Edit ${escapeHtml(selectedModelName)} in code</button>`] : []),
    ]);
    this.applyZoom();
  }

  zoomToFit(): void {
    this.chosenZoom = null;
    this.applyZoom();
  }

  showCard(modelName: string): void {
    const card = this.layout.cards.findIndex((candidate) => candidate.guest === null && candidate.name === modelName);
    this.cards.children[card]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private zoom(): number {
    if (this.chosenZoom !== null) return this.chosenZoom;
    const style = getComputedStyle(this.scroller);
    const width = this.scroller.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    const height = this.scroller.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);

    return Math.max(SMALLEST_FIT, Math.min(1, width / Math.max(1, this.layout.width), height / Math.max(1, this.layout.height)));
  }

  private zoomTo(zoom: number): void {
    this.chosenZoom = Math.max(SMALLEST_ZOOM, Math.min(LARGEST_ZOOM, zoom));
    this.applyZoom();
  }

  private applyZoom(): void {
    if (this.scroller.clientWidth === 0) return;
    const zoom = this.zoom();
    this.canvas.style.width = `${this.layout.width * zoom}px`;
    this.canvas.style.height = `${this.layout.height * zoom}px`;
    this.world.style.transform = `scale(${zoom})`;
  }
}

function cardMarkup(card: MapCard, lines: MarkedLine[], isSelected: boolean): string {
  const place = `left: ${card.left}px; top: ${card.top}px; width: ${card.width}px; height: ${card.height}px`;
  const key = escapeHtml(card.key);
  const name = escapeHtml(card.name);

  if (card.guest) {
    const sketchName = escapeHtml(card.guest.name);

    return `<button type="button" class="map-card guest" style="${place}" aria-label="${name} in ${sketchName}" data-action="openGuest" data-sketch="${escapeHtml(card.guest.id)}" data-model="${name}" data-focus-key="card ${key}"><span class="map-card-origin">${sketchName}</span>${card.lines.map((tokens) => `<span class="map-line">${codeMarkup(tokens)}</span>`).join('')}</button>`;
  }

  const firstLine = card.firstLine ?? 0;

  const rows = card.lines.map((tokens, row) => {
    const author = lines[firstLine + row]?.author;

    return `<span class="map-line"${author ? ` data-author="${author}"` : ''}>${codeMarkup(tokens)}</span>`;
  });

  return `<button type="button" class="map-card${isSelected ? ' selected' : ''}" style="${place}" aria-label="${name}" aria-pressed="${isSelected}" data-action="selectModel" data-model="${name}" data-focus-key="card ${key}">${rows.join('')}</button>`;
}
