import { escapeHtml, htmlElement } from '../markup.ts';
import { ModelWording } from './ModelWording.ts';
import { renderChildren } from './RenderChildren.ts';
import type { SketchReading } from './SketchReadings.ts';

interface ListedOpenPoint {
  key:        string;
  sketchName: string;
  path:       string;
  note:       string | null;
}

/** Asks which open points of the sketches become decisions, before Claude is asked to draft them. */
export class OpenPointChecklist {
  private readonly dialog = document.createElement('dialog');
  private readonly heading:     HTMLElement;
  private readonly list:        HTMLElement;
  private readonly draftButton: HTMLButtonElement;
  private readonly uncheckedKeys = new Set<string>();
  private points:               ListedOpenPoint[] = [];

  constructor(onDraft: (openPoints: string[]) => void) {
    this.heading = htmlElement('<h2 id="open-points-title"></h2>');
    this.list = htmlElement('<ul></ul>');
    this.draftButton = document.createElement('button');
    this.draftButton.type = 'button';
    this.draftButton.className = 'button primary';
    this.dialog.className = 'open-points';
    this.dialog.setAttribute('aria-labelledby', this.heading.id);
    const actions = htmlElement('<div class="actions"></div>');
    const keepButton = htmlElement('<button type="button" class="button">Keep modelling</button>');
    actions.append(this.draftButton, keepButton);
    this.dialog.append(this.heading, this.list, actions);

    this.list.addEventListener('change', (event) => {
      if (!(event.target instanceof HTMLInputElement)) return;

      if (event.target.checked) this.uncheckedKeys.delete(event.target.value);
      else this.uncheckedKeys.add(event.target.value);
      this.renderDraftButton();
    });
    this.draftButton.addEventListener('click', () => {
      const chosen = this.chosenPoints();
      this.close();
      onDraft(chosen.map((point) => ModelWording.openPointReference(point.sketchName, point.path)));
    });
    keepButton.addEventListener('click', () => this.close());
    this.dialog.addEventListener('close', () => this.dialog.remove());
  }

  isOpen(): boolean {
    return this.dialog.open;
  }

  open(readings: SketchReading[]): void {
    this.uncheckedKeys.clear();
    document.body.append(this.dialog);
    this.show(readings);
    this.dialog.showModal();
    this.draftButton.focus();
  }

  close(): void {
    this.dialog.close();
  }

  /** Follows the sketches while the list is open; what was unchecked stays unchecked. */
  show(readings: SketchReading[]): void {
    this.points = readings.flatMap(({ sketch, parsed }) =>
      parsed.openPoints.map((point, index) => {
        const earlierOnSamePath = parsed.openPoints.slice(0, index).filter((earlier) => earlier.path === point.path).length;

        return { key: `${sketch.id} ${point.path} ${earlierOnSamePath}`, sketchName: sketch.name, path: point.path, note: point.note };
      }),
    );
    this.heading.textContent = ModelWording.openPointsTitle([...new Set(this.points.map((point) => point.sketchName))]);
    renderChildren(this.list, this.points.map(pointMarkup));

    for (const input of this.list.querySelectorAll('input')) input.checked = !this.uncheckedKeys.has(input.value);
    this.renderDraftButton();
  }

  private renderDraftButton(): void {
    this.draftButton.textContent = ModelWording.draftButton(this.chosenPoints().length);
  }

  private chosenPoints(): ListedOpenPoint[] {
    return this.points.filter((point) => !this.uncheckedKeys.has(point.key));
  }
}

function pointMarkup(point: ListedOpenPoint): string {
  const key = escapeHtml(point.key);

  return `<li><label><input type="checkbox" value="${key}" data-focus-key="${key}" /><span class="open-point-text"><code>${escapeHtml(point.path)}</code>${point.note ? `<span>${escapeHtml(point.note)}</span>` : ''}</span><span class="open-point-sketch">${escapeHtml(point.sketchName)}</span></label></li>`;
}
