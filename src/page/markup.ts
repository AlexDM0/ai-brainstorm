const iconPaths = {
  pin:          '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  chevronDown:  '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronUp:    '<path d="m18 15-6-6-6 6"/>',
  plus:         '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus:        '<path d="M5 12h14"/>',
  fit:          '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
  check:        '<path d="M20 6 9 17l-5-5"/>',
  undo:         '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  close:        '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  search:       '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  merge:        '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
  legend:       '<rect x="3" y="5" width="6" height="4" rx="2"/><path d="M13 7h8"/><path d="M3 15c2-2 4 2 6 0"/><path d="M13 15h8"/>',
  arrowUp:      '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
} as const;

export type IconName = keyof typeof iconPaths;

export function icon(name: IconName, size = 16, strokeWidth = 2): string {
  return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name]}</svg>`;
}

/** A board file from before the checks can hold a number or nothing where the types say text; that is written as text. */
export function escapeHtml(text: string): string {
  return String(text).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

export function authorDot(author: string): string {
  return `<span class="author-dot" data-author="${escapeHtml(author)}" aria-hidden="true"></span>`;
}

export function authorDots(authors: string[]): string {
  const ordered = ['owner', 'claude'].filter((author) => authors.includes(author));

  return `<span class="author-dots">${ordered.map(authorDot).join('')}</span>`;
}

export function htmlElement(markup: string): HTMLElement {
  const template = document.createElement('template');
  template.innerHTML = markup.trim();
  const first = template.content.firstElementChild;

  if (!(first instanceof HTMLElement)) throw new Error('The markup holds no element');

  return first;
}

/** A part that markup of ours is known to hold; its absence is a mistake in the markup. */
export function partOf(container: ParentNode, selector: string): HTMLElement {
  const part = container.querySelector<HTMLElement>(selector);

  if (!part) throw new Error(`Missing ${selector}`);

  return part;
}

export function keyCap(label: string): string {
  return `<kbd>${escapeHtml(label)}</kbd>`;
}
