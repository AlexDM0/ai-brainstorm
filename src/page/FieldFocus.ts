type Field = HTMLInputElement | HTMLTextAreaElement;

function fieldsIn(container: HTMLElement): Field[] {
  return [...container.querySelectorAll<Field>('[data-draft-key]')];
}

export function focusField(container: HTMLElement, draftKey: string): void {
  fieldsIn(container).find((field) => field.dataset.draftKey === draftKey)?.focus();
}

/** Renders a view again and leaves the focus on the same field, or on the same button or card when that has a `data-focus-key`. */
export function renderAroundFocus(container: HTMLElement, render: () => void): void {
  const focusedField = fieldsIn(container).find((field) => field === document.activeElement);

  if (focusedField) return renderAroundField(container, focusedField, render);
  const focusKey = keyedElementsIn(container).find((element) => element === document.activeElement)?.dataset.focusKey;
  render();

  if (focusKey !== undefined) keyedElementsIn(container).find((element) => element.dataset.focusKey === focusKey)?.focus({ preventScroll: true });
}

/** A focus key for each name. Equal names are told apart by place and count, so when one of them goes the focus goes to none, not to the wrong one. */
export function focusKeysFor(names: string[]): string[] {
  const counts = new Map<string, number>();

  const placed = names.map((name) => {
    const place = (counts.get(name) ?? 0) + 1;
    counts.set(name, place);

    return { name, place };
  });

  return placed.map(({ name, place }) => `${name} ${place}/${counts.get(name)}`);
}

export function giveFocusKeys<KeyedElement extends Pick<HTMLElement, 'dataset'>>(elements: KeyedElement[], nameOf: (element: KeyedElement) => string): void {
  const focusKeys = focusKeysFor(elements.map(nameOf));

  elements.forEach((element, index) => {
    element.dataset.focusKey = focusKeys[index];
  });
}

function keyedElementsIn(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[data-focus-key]')];
}

/** The caret, the selection and the scroll stay as they were too. */
function renderAroundField(container: HTMLElement, focused: Field, render: () => void): void {
  const { selectionStart, selectionEnd, selectionDirection, scrollTop } = focused;
  render();
  const replacement = fieldsIn(container).find((field) => field.dataset.draftKey === focused.dataset.draftKey);

  if (!replacement) return;
  replacement.focus({ preventScroll: true });

  // A checkbox has no caret.
  if (selectionStart !== null) replacement.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined);
  replacement.scrollTop = scrollTop;
}
