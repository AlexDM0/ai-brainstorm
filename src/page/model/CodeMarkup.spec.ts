import { describe, expect, test } from 'bun:test';
import { parseSketch } from '../../lib/model-language/ModelLanguageInterface.ts';
import { codeMarkup } from './CodeMarkup.ts';

/** Sketches hold whatever User or Claude writes, so none of it may turn into markup, and every character has to stay. */

const markupOf = (line: string) => codeMarkup(parseSketch(line).lines[0] ?? []);

const textOf = (markup: string) => markup.replace(/<[^>]*>/g, '').replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));

const HOSTILE_LINES = ['type A = "<img src=x onerror=alert(1)>"', '// </span><script>alert(1)</script>', 'say <b>this</b> & "that"', "type B = Array<'a' | '&amp;'>"];

describe('codeMarkup', () => {
  test('lets nothing from the source become markup', () => {
    for (const line of HOSTILE_LINES) expect(markupOf(line).replace(/<span class="token [a-z- ]+">|<\/span>/gi, '')).not.toMatch(/[<>"']/);
  });

  test('holds the same characters as the source, spaces included', () => {
    for (const line of [...HOSTILE_LINES, '  id:   string  ', '\tname: string']) expect(textOf(markupOf(line))).toBe(line);
  });

  test('names the kind of a token, and what is wrong with it', () => {
    expect(markupOf('type A = string')).toContain('<span class="token token-keyword">type</span>');
    expect(markupOf('type A = strng')).toMatch(/<span class="token token-\w+ token-error">strng<\/span>/);
  });
});
