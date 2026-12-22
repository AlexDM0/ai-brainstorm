import type { ThemePreference } from '../shared/board.ts';
import { htmlElement } from './markup.ts';
import { ThemeChoice } from './ThemeChoice.ts';

const names: Record<ThemePreference, string> = { system: 'Auto', light: 'Light', dark: 'Dark' };

/** Forge's theme glyph: a circle, its right half filled for Auto, open for Light and filled for Dark. */
function glyph(choice: ThemePreference): string {
  const half = choice === 'system' ? '<path class="theme-glyph-half" d="M8 2.5 A5.5 5.5 0 0 1 8 13.5 Z" />' : '';

  return `<svg class="theme-glyph" data-choice="${choice}" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" />${half}</svg>`;
}

/** Forge's theme button: one press moves Auto to Light to Dark and round. Auto follows the system as it changes. */
export function mountThemeControl(container: HTMLElement, showFailure: (message: string) => void): void {
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  const button = htmlElement(`<button type="button" class="help-button theme-button"></button>`);
  const choice = new ThemeChoice({ onChange: show, onSaveFailure: showFailure });

  function applyTheme(): void {
    const isDark = choice.current() === 'dark' || (choice.current() === 'system' && darkQuery.matches);

    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  }

  function show(): void {
    const label = `Theme: ${names[choice.current()]}. Press for ${names[choice.next()]}.`;

    applyTheme();
    button.innerHTML = glyph(choice.current());
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  button.addEventListener('click', () => void choice.chooseNext());
  container.replaceChildren(button);
  show();
  darkQuery.addEventListener('change', applyTheme);
  void choice.load();
}
