import { afterEach, beforeEach, expect, test } from 'bun:test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ScratchBoard } from '../testing/ScratchBoard.ts';
import { readPreferences, writePreferences } from './PreferencesFile.ts';

/** The theme follows User over all sessions; anything else than a known theme counts as no choice. */

let scratch: ScratchBoard;
let filePath: string;

beforeEach(() => {
  scratch = new ScratchBoard();
  filePath = join(scratch.folder, 'preferences.json');
});

afterEach(() => scratch.remove());

test('a chosen theme is kept, and without one the system decides', () => {
  expect(readPreferences(filePath)).toEqual({ theme: 'system' });
  expect(writePreferences(filePath, { theme: 'dark' })).toEqual({ theme: 'dark' });
  expect(writePreferences(filePath, {})).toEqual({ theme: 'dark' });
  expect(readPreferences(filePath)).toEqual({ theme: 'dark' });
});

test('an unknown theme is not taken over, neither from a request nor from the file', () => {
  expect(writePreferences(filePath, JSON.parse('{"theme":"pink"}'))).toEqual({ theme: 'system' });
  writeFileSync(filePath, '{"theme":"pink"}');
  expect(readPreferences(filePath)).toEqual({ theme: 'system' });
});

test('a file that cannot be used counts as no choice, and the next save repairs it', () => {
  for (const text of ['', '{"theme":"da', 'null', '[]', '5']) {
    writeFileSync(filePath, text);
    expect(readPreferences(filePath)).toEqual({ theme: 'system' });
    expect(writePreferences(filePath, { theme: 'dark' })).toEqual({ theme: 'dark' });
    expect(readPreferences(filePath)).toEqual({ theme: 'dark' });
  }
});
