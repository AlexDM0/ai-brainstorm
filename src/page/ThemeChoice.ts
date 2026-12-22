import type { ThemePreference } from '../shared/board.ts';
import { readPreferences, savePreferences } from './api.ts';

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];

interface ThemeChoiceListeners {
  onChange(): void;
  onSaveFailure(message: string): void;
}

/** The theme that User chose. It lives in the preferences file beside the board server, so it holds in every session. */
export class ThemeChoice {
  private chosen: ThemePreference = 'system';
  private userHasChosen = false;

  constructor(private readonly listeners: ThemeChoiceListeners) {}

  current(): ThemePreference {
    return this.chosen;
  }

  next(): ThemePreference {
    return THEMES[(THEMES.indexOf(this.chosen) + 1) % THEMES.length] ?? 'system';
  }

  /** Without an answer the theme stays on Auto; a choice that User made meanwhile stays too. */
  async load(): Promise<void> {
    const stored = await readPreferences().catch(() => null);

    if (!stored || this.userHasChosen) return;
    this.chosen = stored.theme;
    this.listeners.onChange();
  }

  /** The page keeps the new theme also when it cannot be saved. */
  async chooseNext(): Promise<void> {
    this.userHasChosen = true;
    this.chosen = this.next();
    this.listeners.onChange();

    try {
      await savePreferences({ theme: this.chosen });
    } catch (error) {
      this.listeners.onSaveFailure(`The theme is not saved: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
