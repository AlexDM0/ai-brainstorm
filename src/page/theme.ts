import type { ThemePreference, UserPreferences } from '../shared/board.ts';
import { htmlElement } from './markup.ts';

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const cycle: ThemePreference[] = ['system', 'light', 'dark'];
const names: Record<ThemePreference, string> = { system: 'Auto', light: 'Light', dark: 'Dark' };

let preference: ThemePreference = 'system';

function applyTheme(): void {
  const dark = preference === 'dark' || (preference === 'system' && darkQuery.matches);

  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

function nextOf(current: ThemePreference): ThemePreference {
  return cycle[(cycle.indexOf(current) + 1) % cycle.length] ?? 'system';
}

/** Forge's theme glyph: a circle, its right half filled for Auto, open for Light and filled for Dark. */
function glyph(choice: ThemePreference): string {
  const half = choice === 'system' ? '<path class="theme-glyph-half" d="M8 2.5 A5.5 5.5 0 0 1 8 13.5 Z" />' : '';

  return `<svg class="theme-glyph" data-choice="${choice}" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" />${half}</svg>`;
}

/**
 * Forge's theme button: one press moves Auto to Light to Dark and round. The choice lives in the user preferences file
 * beside the board server, so it holds in every session; Auto follows the system as it changes.
 */
export function mountThemeControl(container: HTMLElement): void {
  const button = htmlElement(`<button type="button" class="help-button theme-button"></button>`);

  const show = () => {
    const label = `Theme: ${names[preference]}. Press for ${names[nextOf(preference)]}.`;

    button.innerHTML = glyph(preference);
    button.setAttribute('aria-label', label);
    button.title = label;
  };

  button.addEventListener('click', async () => {
    preference = nextOf(preference);
    applyTheme();
    show();
    await fetch('/api/preferences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ theme: preference }) });
  });

  container.replaceChildren(button);
  applyTheme();
  show();
  darkQuery.addEventListener('change', applyTheme);
  void fetch('/api/preferences')
    .then(async (response) => {
      const stored: UserPreferences = await response.json();

      preference = stored.theme;
      applyTheme();
      show();
    })
    .catch(() => {});
}
