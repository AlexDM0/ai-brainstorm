type Field = HTMLInputElement | HTMLTextAreaElement;

function fieldsIn(container: HTMLElement): Field[] {
  return [...container.querySelectorAll<Field>('[data-draft-key]')];
}

export function focusField(container: HTMLElement, draftKey: string): void {
  fieldsIn(container).find((field) => field.dataset.draftKey === draftKey)?.focus();
}

/** Renders a view again and leaves User in the same field, with the caret, the selection and the scroll as they were. */
export function renderAroundFocus(container: HTMLElement, render: () => void): void {
  const focused = fieldsIn(container).find((field) => field === document.activeElement);

  if (!focused) return render();
  const { selectionStart, selectionEnd, selectionDirection, scrollTop } = focused;
  render();
  const replacement = fieldsIn(container).find((field) => field.dataset.draftKey === focused.dataset.draftKey);

  if (!replacement) return;
  replacement.focus({ preventScroll: true });

  // A checkbox has no caret.
  if (selectionStart !== null) replacement.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined);
  replacement.scrollTop = scrollTop;
}
