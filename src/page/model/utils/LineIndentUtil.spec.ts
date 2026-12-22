import { describe, expect, test } from 'bun:test';
import { type LineEdit, LineIndentUtil } from './LineIndentUtil.ts';

/**
 * In the cases `[` and `]` mark the selection. What matters is which lines a selection counts as touching, and that it
 * holds the same characters afterwards.
 */

function applied(marked: string, change: (text: string, selectionStart: number, selectionEnd: number) => LineEdit): string {
  const selectionStart = marked.indexOf('[');
  const selectionEnd = marked.indexOf(']') - 1;
  const text = marked.replace(/[[\]]/g, '');
  const edit = change(text, selectionStart, selectionEnd);
  const result = text.slice(0, edit.start) + edit.text + text.slice(edit.end);

  return `${result.slice(0, edit.selectionStart)}[${result.slice(edit.selectionStart, edit.selectionEnd)}]${result.slice(edit.selectionEnd)}`;
}

const indent = (marked: string) => applied(marked, LineIndentUtil.indented);
const outdent = (marked: string) => applied(marked, LineIndentUtil.outdented);

describe('LineIndentUtil', () => {
  test('indents every line the selection touches, and only those', () => {
    expect(indent('a\nb[b\nc]c\nd')).toBe('a\n  b[b\n  c]c\nd');
  });

  test('leaves the line alone at whose start the selection ends', () => {
    expect(indent('[a\n]b')).toBe('[  a\n]b');
  });

  test('puts no spaces on an empty line', () => {
    expect(indent('[a\n\nb]')).toBe('[  a\n\n  b]');
    expect(indent('[\na]')).toBe('[\n  a]');
  });

  test('takes one indent off, also half of one or a tab', () => {
    expect(outdent('[    a\n b\n\tc\nd]')).toBe('[  a\nb\nc\nd]');
  });

  test('keeps the selection in its line when the indent before it goes', () => {
    expect(outdent('x\n [ a]')).toBe('x\n[a]');
    expect(outdent('x\n  a[]b')).toBe('x\na[]b');
    expect(outdent('  a\n [] b')).toBe('  a\n[]b');
  });

  test('gives the text back when an indent is taken off again', () => {
    const text = 'interface A {\n  [id: string\n\n  na]me: string\n}';
    expect(outdent(indent(text))).toBe(text);
  });
});
