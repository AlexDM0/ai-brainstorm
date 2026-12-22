import { describe, expect, test } from 'bun:test';
import { type TextEdit, TextChangeUtil } from './TextChangeUtil.ts';

/**
 * A change from Claude may arrive while User types. The cases that matter are the ones where the caret would jump: lines
 * arriving above it, on its own line, right at it, and several changes at once.
 */

function applied(text: string, edits: TextEdit[]): string {
  return [...edits].reverse().reduce((current, edit) => current.slice(0, edit.start) + edit.text + current.slice(edit.end), text);
}

/** The caret is written as `^` in both texts. */
function expectCaretToMove(beforeWithCaret: string, afterWithCaret: string): void {
  const before = beforeWithCaret.replace('^', '');
  const after = afterWithCaret.replace('^', '');
  const edits = TextChangeUtil.editsBetween(before, after);

  expect(applied(before, edits)).toBe(after);
  expect(TextChangeUtil.positionAfter(edits, beforeWithCaret.indexOf('^'))).toBe(afterWithCaret.indexOf('^'));
}

describe('editsBetween', () => {
  test('finds nothing between equal texts', () => {
    expect(TextChangeUtil.editsBetween('a\nb', 'a\nb')).toEqual([]);
  });

  test('keeps an edit to the characters that differ', () => {
    expect(TextChangeUtil.editsBetween('id: string\n', 'id: number\n')).toEqual([{ start: 4, end: 10, text: 'number' }]);
  });

  test('turns every text into every other one', () => {
    const texts = ['', '\n', 'a', 'a\n', 'a\nb', 'b\na', 'a\n\nb\n', 'x\na\nb\nc', 'a\nc\nb\nx\n', '\n\na'];

    for (const before of texts) for (const after of texts) expect(applied(before, TextChangeUtil.editsBetween(before, after))).toBe(after);
  });

  test('leaves the lines between two changes alone', () => {
    expect(TextChangeUtil.editsBetween('a\nkeep\nb\n', 'a\nnew\nkeep\n')).toEqual([
      { start: 2, end: 2, text: 'new\n' },
      { start: 7, end: 9, text: '' },
    ]);
  });
});

describe('positionAfter', () => {
  test('leaves a caret above the change where it is', () => {
    expectCaretToMove('a^b\nc', 'a^b\nc\nd');
  });

  test('moves the caret down with its line when lines arrive above it', () => {
    expectCaretToMove('a\nb^c\n', 'a\nnew\nb^c\n');
  });

  test('moves a caret at the start of its line down with that line', () => {
    expectCaretToMove('a\n^bc\n', 'a\nnew\n^bc\n');
  });

  test('keeps a caret at the end of the text in front of lines added after it', () => {
    expectCaretToMove('a\nb^', 'a\nb^\nnew');
  });

  test('keeps the caret beside its characters when the start of its line changes', () => {
    expectCaretToMove('id: string^\n', 'identifier: string^\n');
  });

  test('puts the caret at the end of a shorter replacement', () => {
    expectCaretToMove('x: abcdef^gh\n', 'x: 12^\n');
  });

  test('puts the caret where its removed line stood', () => {
    expectCaretToMove('a\ngo^ne\nb\n', 'a\n^b\n');
  });

  test('adds up several changes above the caret', () => {
    expectCaretToMove('a\nkeep\nb\nkeep too\nc^\n', 'new\na\nkeep\nkeep too\nc^\n');
  });
});
