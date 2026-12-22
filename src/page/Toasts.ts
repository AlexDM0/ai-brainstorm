import { escapeHtml, htmlElement, icon, keyCap } from './markup.ts';

const TOAST_MILLISECONDS = 5000;

/** Says in the corner what just happened, one thing at a time. */
export class Toasts {
  constructor(private readonly stack: HTMLElement) {}

  /** With `onUndo` the toast has a button that takes back what it tells of. */
  show(message: string, onUndo?: () => void): void {
    const toast = this.add('toast', `<span class="check">${icon('check', 13, 2.6)}</span>`, message, onUndo ? `<button type="button" class="undo-button">${icon('undo', 14)}Undo</button>${keyCap('Z')}` : '');

    toast.querySelector('.undo-button')?.addEventListener('click', () => {
      toast.remove();
      onUndo?.();
    });
  }

  showFailure(message: string): void {
    this.add('toast error', '', message, '');
  }

  private add(className: string, mark: string, message: string, action: string): HTMLElement {
    const toast = htmlElement(`<div class="${className}" role="status">
      ${mark}
      <span class="toast-text">${escapeHtml(message)}</span>
      ${action}
      <span class="track"></span>
    </div>`);

    this.stack.replaceChildren(toast);
    setTimeout(() => toast.remove(), TOAST_MILLISECONDS);

    return toast;
  }
}
