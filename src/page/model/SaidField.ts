import { htmlElement } from '../markup.ts';

interface SaidFieldOptions {
  /** Tells if the words reached the board. */
  onSay(sketchId: string, said: string): Promise<boolean>;
}

/** "Say or write a change": one field for both modes, with the unsent words kept per sketch. */
export class SaidField {
  readonly element:         HTMLElement;
  private readonly field:   HTMLTextAreaElement;
  private readonly label:   HTMLElement;
  private readonly caption: HTMLElement;
  private readonly drafts = new Map<string, string>();
  private sketchId:         string | null = null;

  constructor(private readonly options: SaidFieldOptions) {
    this.element = htmlElement(`<form class="said-form">
      <label for="said-field"></label>
      <div class="said-row"><div class="said-footer"><span class="said-sketch"></span><button type="submit" class="button">Model this</button></div></div>
    </form>`);
    this.field = document.createElement('textarea');
    this.field.id = 'said-field';
    this.label = this.element.querySelector('label') ?? this.element;
    this.caption = this.element.querySelector<HTMLElement>('.said-sketch') ?? this.element;
    this.element.querySelector('.said-row')?.prepend(this.field);

    this.field.addEventListener('input', () => {
      if (this.sketchId) this.drafts.set(this.sketchId, this.field.value);
    });
    this.field.addEventListener('keydown', (event) => {
      if (event.isComposing) return;

      if (event.key === 'Escape') this.field.blur();

      if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      void this.say();
    });
    this.element.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.say();
    });
  }

  show(sketchId: string, sketchName: string, about: string | null): void {
    this.label.textContent = about ? `Say or write a change to ${about}` : 'Say or write a change';
    this.caption.textContent = sketchName;

    if (this.sketchId === sketchId) return;
    this.sketchId = sketchId;
    this.field.value = this.drafts.get(sketchId) ?? '';
  }

  /** Clears the field at once and puts the words back when they could not be sent. */
  private async say(): Promise<void> {
    const sketchId = this.sketchId;
    const said = this.field.value;

    if (!sketchId || !said.trim()) return;
    this.write(sketchId, '');

    if (!(await this.options.onSay(sketchId, said.trim()))) this.putBack(sketchId, said);
  }

  /** Returns words that could not be sent to the field, above what was typed since. */
  putBack(sketchId: string, said: string): void {
    const typedSince = this.drafts.get(sketchId) ?? '';
    this.write(sketchId, typedSince ? `${said}\n${typedSince}` : said);
  }

  private write(sketchId: string, text: string): void {
    this.drafts.set(sketchId, text);

    if (this.sketchId === sketchId) this.field.value = text;
  }
}
