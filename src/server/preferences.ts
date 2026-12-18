import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ThemePreference, UserPreferences } from '../shared/board.ts';

/** One file beside the board's code, shared by every session on every port, so a preference follows the owner. */
const preferencesPath = resolve(import.meta.dir, '../../user-preferences.json');
const themes: ThemePreference[] = ['system', 'light', 'dark'];

export function readPreferences(): UserPreferences {
  if (!existsSync(preferencesPath)) return { theme: 'system' };
  const stored: Partial<UserPreferences> = JSON.parse(readFileSync(preferencesPath, 'utf8'));

  return { theme: themes.find((theme) => theme === stored.theme) ?? 'system' };
}

export function writePreferences(change: Partial<UserPreferences>): UserPreferences {
  const preferences = readPreferences();
  const theme = themes.find((candidate) => candidate === change.theme);

  if (theme) preferences.theme = theme;
  const temporaryPath = `${preferencesPath}.tmp`;

  writeFileSync(temporaryPath, `${JSON.stringify(preferences, null, 2)}\n`);
  renameSync(temporaryPath, preferencesPath);

  return preferences;
}
