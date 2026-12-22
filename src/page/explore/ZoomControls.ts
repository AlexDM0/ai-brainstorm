import { htmlElement, icon, partOf } from '../markup.ts';

interface ZoomControlsOptions {
  onZoomIn(): void;
  onZoomOut(): void;
  onFit(): void;
  /** Tells if the legend shows after the press. */
  onLegend(): boolean;
}

/** The buttons in the corner of the graph. */
export class ZoomControls {
  readonly element = htmlElement(`<div class="zoom-controls" role="group" aria-label="Zoom">
    <button type="button" data-zoom="out" aria-label="Zoom out">${icon('minus', 15)}</button>
    <button type="button" data-zoom="fit" aria-label="Fit to view" aria-pressed="true">${icon('fit', 15)}</button>
    <button type="button" data-zoom="in" aria-label="Zoom in">${icon('plus', 15)}</button>
    <button type="button" data-zoom="legend" aria-label="Legend" aria-pressed="false">${icon('legend', 15)}</button>
  </div>`);

  private readonly fitButton = partOf(this.element, '[data-zoom="fit"]');

  constructor({ onZoomIn, onZoomOut, onFit, onLegend }: ZoomControlsOptions) {
    const legendButton = partOf(this.element, '[data-zoom="legend"]');

    partOf(this.element, '[data-zoom="out"]').addEventListener('click', onZoomOut);
    partOf(this.element, '[data-zoom="in"]').addEventListener('click', onZoomIn);
    this.fitButton.addEventListener('click', onFit);
    legendButton.addEventListener('click', () => legendButton.setAttribute('aria-pressed', String(onLegend())));
  }

  showFit(followsFit: boolean): void {
    this.fitButton.setAttribute('aria-pressed', String(followsFit));
  }
}
