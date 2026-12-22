import { describe, expect, test } from 'bun:test';
import { authorDot, escapeHtml } from './markup.ts';
import { HOSTILE_TEXT, hostileTextIsLive } from './testing/HostileText.ts';

/** Every value from the board passes through here, also one that an old board file holds as something else than text. */

describe('escapeHtml', () => {
  test('escapes what could end a text or an attribute', () => {
    expect(escapeHtml(`<a b="c" d='e'>&`)).toBe('&#60;a b=&#34;c&#34; d=&#39;e&#39;&#62;&#38;');
  });

  test('writes a stored value that is not text as text', () => {
    expect(escapeHtml(JSON.parse('7'))).toBe('7');
  });
});

describe('authorDot', () => {
  test('escapes the author', () => {
    expect(hostileTextIsLive(authorDot(HOSTILE_TEXT))).toBe(false);
  });
});
