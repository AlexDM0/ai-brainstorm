import { existsSync, readFileSync } from 'node:fs';
import type { ThemePreference, UserPreferences } from '../../shared/board.ts';
import type { JsonValue } from './@types/FieldCheckTypes.ts';
import { writeFileAtomically } from './WriteFileAtomically.ts';

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];

/** A file that cannot be used counts as no choice; the next save replaces it. */
export function readPreferences(filePath: string): UserPreferences {
  if (!existsSync(filePath)) return { theme: 'system' };
  const stored = parsedPreferences(readFileSync(filePath, 'utf8'));

  return { theme: THEMES.find((theme) => theme === stored?.theme) ?? 'system' };
}

function parsedPreferences(text: string): Partial<UserPreferences> | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function writePreferences(filePath: string, change: { theme?: JsonValue }): UserPreferences {
  const preferences = readPreferences(filePath);
  const theme = THEMES.find((candidate) => candidate === change.theme);

  if (theme) preferences.theme = theme;
  writeFileAtomically(filePath, `${JSON.stringify(preferences, null, 2)}\n`);

  return preferences;
}
