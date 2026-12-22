import { describe, expect, test } from 'bun:test';
import { AddressUtil } from './AddressUtil.ts';

/** The cases that matter are the ways to write an address that a browser still reads as a script. */

describe('AddressUtil', () => {
  test.each(['https://example.org/a#D1', 'http://localhost:4400', 'mailto:alex@example.org', '//example.org', 'docs/reference.md', '#part'])('lets %p open as a link', (address) => {
    expect(AddressUtil.isSafeLink(address)).toBe(true);
  });

  test.each(['javascript:alert(1)', ' JaVaScript:alert(1)', 'java\tscript:alert(1)', '\u0001javascript:alert(1)', 'vbscript:x', 'data:text/html,<script>alert(1)</script>', 'https://[broken'])('refuses %p as a link', (address) => {
    expect(AddressUtil.isSafeLink(address)).toBe(false);
  });

  test('lets an image come from the web or from its own data, and from no other kind of data', () => {
    expect(AddressUtil.isSafeImage('https://example.org/a.png')).toBe(true);
    expect(AddressUtil.isSafeImage('data:image/png;base64,AAAA')).toBe(true);
    expect(AddressUtil.isSafeImage('data:text/html,hello')).toBe(false);
    expect(AddressUtil.isSafeImage('javascript:alert(1)')).toBe(false);
  });
});
