/** The name of the open sketch, edited in place. What is being typed stays, whatever the board does meanwhile. */
export class SketchNameField {
  readonly element = document.createElement('input');
  private sketchId: string | null = null;
  /** The name as last shown or given; the field holds a name still being typed when it differs. */
  private shownName = '';

  constructor(private readonly onRename: (sketchId: string, name: string) => void) {
    this.element.type = 'text';
    this.element.className = 'sketch-name';
    this.element.autocomplete = 'off';
    this.element.spellcheck = false;
    this.element.setAttribute('aria-label', 'Name of the sketch');

    this.element.addEventListener('blur', () => this.commit());
    this.element.addEventListener('keydown', (event) => {
      if (event.isComposing) return;

      if (event.key === 'Enter') this.element.blur();

      if (event.key === 'Escape') {
        this.element.value = this.shownName;
        this.element.blur();
      }
    });
  }

  show(sketchId: string, name: string): void {
    const showsOtherSketch = this.sketchId !== sketchId;

    if (!showsOtherSketch && name === this.shownName) return;

    if (showsOtherSketch) this.commit();
    const isBeingTyped = !showsOtherSketch && this.element.value !== this.shownName && document.activeElement === this.element;
    this.sketchId = sketchId;
    this.shownName = name;

    if (!isBeingTyped) this.element.value = name;
  }

  /** Gives the typed name to the sketch; an empty one falls back to the name it has. */
  commit(): void {
    const name = this.element.value.trim();

    if (!name) this.element.value = this.shownName;

    if (!this.sketchId || !name || name === this.shownName) return;
    this.shownName = name;
    this.element.value = name;
    this.onRename(this.sketchId, name);
  }

  selectAll(): void {
    this.element.focus();
    this.element.select();
  }
}
