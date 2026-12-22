import { htmlElement } from '../markup.ts';

const markupOfElement = new WeakMap<Element, string>();

function build(markup: string): HTMLElement {
  const element = htmlElement(markup);
  markupOfElement.set(element, markup);

  return element;
}

/**
 * Makes the children of a container match a list of markups and leaves every child that already does in place. The board
 * renders at any moment, also between pressing and releasing a button, and a click is lost when its button is replaced.
 */
export function renderChildren(container: HTMLElement, markups: string[]): void {
  const existing = [...container.children];
  const focused = document.activeElement;
  const focusKey = focused instanceof HTMLElement && container.contains(focused) ? focused.dataset.focusKey : undefined;
  const shorter = Math.min(existing.length, markups.length);
  const matches = (element: Element | undefined, markup: string | undefined) => element !== undefined && markupOfElement.get(element) === markup;
  let prefix = 0;
  let suffix = 0;

  while (prefix < shorter && matches(existing[prefix], markups[prefix])) prefix += 1;

  while (suffix < shorter - prefix && matches(existing[existing.length - 1 - suffix], markups[markups.length - 1 - suffix])) suffix += 1;
  const outdated = existing.slice(prefix, existing.length - suffix);
  const following = existing[existing.length - suffix] ?? null;

  markups.slice(prefix, markups.length - suffix).forEach((markup, index) => {
    const current = outdated[index];

    if (!current) container.insertBefore(build(markup), following);
    else if (!matches(current, markup)) current.replaceWith(build(markup));
  });

  for (const surplus of outdated.slice(markups.length - suffix - prefix)) surplus.remove();

  if (focusKey !== undefined && !container.contains(document.activeElement)) {
    container.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
  }
}
