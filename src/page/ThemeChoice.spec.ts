import { type Mock, afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { ThemeChoice } from './ThemeChoice.ts';

/** The page opens before the stored theme is read, and the server can be gone when User chooses one. */

describe('ThemeChoice', () => {
  let fetching:    Mock<typeof fetch>;
  let failures:    string[];
  let shownThemes: string[];
  let choice:      ThemeChoice;

  beforeEach(() => {
    fetching = spyOn(globalThis, 'fetch');
    failures = [];
    shownThemes = [];
    choice = new ThemeChoice({ onChange: () => shownThemes.push(choice.current()), onSaveFailure: (message) => failures.push(message) });
  });

  afterEach(() => fetching.mockRestore());

  test('takes over the stored theme', async () => {
    fetching.mockResolvedValueOnce(Response.json({ theme: 'dark' }));
    await choice.load();

    expect(shownThemes).toEqual(['dark']);
  });

  test('keeps the theme that User chose while the stored one was still being read', async () => {
    const { promise: stored, resolve: answer } = Promise.withResolvers<Response>();
    fetching.mockReturnValueOnce(stored);
    const loading = choice.load();
    fetching.mockResolvedValueOnce(Response.json({ theme: 'light' }));
    await choice.chooseNext();
    answer(Response.json({ theme: 'dark' }));
    await loading;

    expect(choice.current()).toBe('light');
    expect(shownThemes).toEqual(['light']);
  });

  test('stays on Auto, without a message, when the stored theme cannot be read', async () => {
    fetching.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await choice.load();
    fetching.mockResolvedValueOnce(Response.json({ error: 'No' }, { status: 403 }));
    await choice.load();

    expect(choice.current()).toBe('system');
    expect(failures).toEqual([]);
  });

  test('saves the next theme', async () => {
    fetching.mockResolvedValueOnce(Response.json({ theme: 'light' }));
    await choice.chooseNext();

    expect(JSON.parse(String(fetching.mock.lastCall?.[1]?.body))).toEqual({ theme: 'light' });
    expect(failures).toEqual([]);
  });

  test('keeps the theme on the page and says so when it cannot be saved', async () => {
    fetching.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await choice.chooseNext();
    fetching.mockResolvedValueOnce(Response.json({ error: 'The disk is full' }, { status: 500 }));
    await choice.chooseNext();

    expect(shownThemes).toEqual(['light', 'dark']);
    expect(failures).toEqual(['The theme is not saved: Failed to fetch', 'The theme is not saved: The disk is full']);
  });
});
