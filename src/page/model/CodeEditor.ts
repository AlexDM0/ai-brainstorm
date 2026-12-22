import { htmlElement } from '../markup.ts';
import { renderChildren } from './RenderChildren.ts';
import { LineIndentUtil } from './utils/LineIndentUtil.ts';
import { TextChangeUtil } from './utils/TextChangeUtil.ts';

interface CodeEditorOptions {
  onType(sketchId: string, text: string): void;
  onComposing(sketchId: string, composing: boolean): void;
  onLeave(): void;
}

interface Viewpoint {
  selectionStart: number;
  selectionEnd:   number;
  scrollTop:      number;
}

/**
 * A transparent text field over the same text in colour. The field is never rebuilt and its text is set only when it
 * differs, so the caret, the scroll position, composition and the browser's own undo outlive every render.
 */
export class CodeEditor {
  readonly element:       HTMLElement;
  private readonly field: HTMLTextAreaElement;
  private readonly lines: HTMLElement;
  private readonly viewpoints = new Map<string, Viewpoint>();
  private sketchId:       string | null = null;
  private textIsBeingReplaced = false;
  private isComposing = false;

  constructor(private readonly options: CodeEditorOptions) {
    this.element = htmlElement('<div class="code-editor"><div class="code-surface"></div></div>');
    this.lines = htmlElement('<div class="code-lines"></div>');
    this.field = document.createElement('textarea');
    this.field.className = 'code-field';
    this.field.spellcheck = false;
    this.field.autocomplete = 'off';
    this.field.autocapitalize = 'off';
    this.field.placeholder = 'Say what you want to keep track of, or write it as code.';
    this.element.firstElementChild?.append(this.lines, this.field);

    this.field.addEventListener('input', () => {
      if (this.textIsBeingReplaced || !this.sketchId) return;
      options.onType(this.sketchId, this.field.value);
      this.field.scrollTop = 0;
      this.showLine(this.caretLine());
    });
    this.field.addEventListener('compositionstart', () => this.setComposing(true));
    this.field.addEventListener('compositionend', () => this.setComposing(false));
    this.field.addEventListener('blur', () => {
      this.setComposing(false);
      options.onLeave();
    });
    this.field.addEventListener('keydown', (event) => this.handleKey(event));
    // Pressing a button beside the code keeps the caret in the code.
    this.lines.addEventListener('mousedown', (event) => {
      event.preventDefault();

      if (!this.isComposing) return;
      this.finishWord();
      this.focus();
    });
  }

  isShowing(sketchId: string): boolean {
    return this.sketchId === sketchId;
  }

  open(sketchId: string, text: string): void {
    this.finishWord();

    // Finishing a word can render this sketch already.
    if (this.sketchId === sketchId) return;

    if (this.sketchId) this.viewpoints.set(this.sketchId, { selectionStart: this.field.selectionStart, selectionEnd: this.field.selectionEnd, scrollTop: this.element.scrollTop });
    this.sketchId = sketchId;
    this.field.value = text;
  }

  /** Ends a word that is being composed; the browser itself does not once the field is hidden or holds another text. */
  finishWord(): void {
    if (this.isComposing) this.field.blur();
    this.setComposing(false);
  }

  describeAs(name: string): void {
    this.field.setAttribute('aria-label', `Code of ${name}`);
  }

  /** Puts the view back where it was in this sketch; its lines must be rendered first. */
  restoreViewpoint(): void {
    const viewpoint = this.sketchId ? this.viewpoints.get(this.sketchId) : undefined;
    this.field.setSelectionRange(viewpoint?.selectionStart ?? 0, viewpoint?.selectionEnd ?? 0);
    this.element.scrollTop = viewpoint?.scrollTop ?? 0;
  }

  renderLines(markups: string[]): void {
    renderChildren(this.lines, markups);
  }

  lineOf(element: Element): number {
    const line = element.closest('.code-line');

    return line ? [...this.lines.children].indexOf(line) : -1;
  }

  /** Takes over a text that was changed elsewhere, edit by edit, with the caret kept beside the same characters. */
  replaceText(text: string): void {
    const edits = TextChangeUtil.editsBetween(this.field.value, text);

    if (edits.length === 0) return;
    const { selectionStart, selectionEnd, selectionDirection } = this.field;
    const scrollTop = this.element.scrollTop;
    this.textIsBeingReplaced = true;

    // Only text typed through the browser joins its undo history, and that works only in the focused field.
    if (document.activeElement === this.field) {
      for (const edit of [...edits].reverse()) {
        this.field.setSelectionRange(edit.start, edit.end);
        document.execCommand(edit.text ? 'insertText' : 'delete', false, edit.text);
      }
    }

    if (this.field.value !== text) this.field.value = text;
    this.textIsBeingReplaced = false;
    this.field.setSelectionRange(TextChangeUtil.positionAfter(edits, selectionStart), TextChangeUtil.positionAfter(edits, selectionEnd), selectionDirection);
    this.field.scrollTop = 0;
    this.element.scrollTop = scrollTop;
  }

  focus(): void {
    this.field.focus({ preventScroll: true });
  }

  jumpToLine(line: number): void {
    const offset = this.field.value.split('\n').slice(0, line).join('\n').length + (line > 0 ? 1 : 0);
    this.focus();
    this.field.setSelectionRange(offset, offset);
    this.lines.children[line]?.scrollIntoView({ block: 'center' });
  }

  private setComposing(composing: boolean): void {
    if (this.isComposing === composing) return;
    this.isComposing = composing;

    if (this.sketchId) this.options.onComposing(this.sketchId, composing);
  }

  private caretLine(): number {
    return this.field.value.slice(0, this.field.selectionEnd).split('\n').length - 1;
  }

  private showLine(line: number): void {
    this.lines.children[line]?.scrollIntoView({ block: 'nearest' });
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.isComposing) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      this.field.blur();
    } else if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      this.shiftSelection(event.shiftKey);
    }
  }

  private shiftSelection(takesIndentOff: boolean): void {
    const { value, selectionStart, selectionEnd, selectionDirection } = this.field;

    if (!takesIndentOff && selectionStart === selectionEnd) {
      document.execCommand('insertText', false, LineIndentUtil.INDENT);

      return;
    }

    const edit = takesIndentOff ? LineIndentUtil.outdented(value, selectionStart, selectionEnd) : LineIndentUtil.indented(value, selectionStart, selectionEnd);

    if (edit.text === value.slice(edit.start, edit.end)) return;
    this.field.setSelectionRange(edit.start, edit.end);
    document.execCommand(edit.text ? 'insertText' : 'delete', false, edit.text);
    this.field.setSelectionRange(edit.selectionStart, edit.selectionEnd, selectionDirection);
  }
}
