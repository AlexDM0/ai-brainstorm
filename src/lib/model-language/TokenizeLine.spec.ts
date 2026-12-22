import { describe, expect, test } from 'bun:test';
import { tokenizeLine } from './TokenizeLine.ts';

/** The line between code and a dictated sentence, and quotes and comments that hold each other's marks. */

function kindsIn(lineText: string): string {
  return tokenizeLine(lineText, 0).filter(({ kind }) => kind !== 'space').map(({ text, kind }) => `${kind} ${text}`).join(', ');
}

describe('tokenizeLine', () => {
  test.each(['a lesson has a title', '  Lessons, from a run', 'één les heeft een bron', "a lesson's source changes"])('takes %j as said', (lineText) => {
    expect(tokenizeLine(lineText, 3)).toEqual([{ text: lineText, kind: 'said', line: 3, start: 0 }]);
  });

  test.each(['interface Run extends Base {', 'type my new model', '  minutes number', '  a: b', ''])('takes %j as code', (lineText) => {
    expect(tokenizeLine(lineText, 0).some(({ kind }) => kind === 'said')).toBe(false);
  });

  test('keeps quotes and comments apart', () => {
    expect(kindsIn('a: "x // y" // "z')).toBe('word a, punctuation :, literal "x // y", comment // "z');
    expect(kindsIn("b: 'open // y")).toBe("word b, punctuation :, unclosed 'open // y");
  });

  test('reads a negative number and an escaped quote as part of the literal', () => {
    expect(kindsIn('a: -1 | -2.5')).toBe('word a, punctuation :, literal -1, punctuation |, literal -2.5');
    expect(kindsIn('a: "say \\"b\\"" | \'it\\\'s\'')).toBe('word a, punctuation :, literal "say \\"b\\"", punctuation |, literal \'it\\\'s\'');
    expect(kindsIn('a: "open\\"')).toBe('word a, punctuation :, unclosed "open\\"');
  });

  test('gives the start of each token', () => {
    expect(tokenizeLine('a: 1.5', 2).map(({ start }) => start)).toEqual([0, 1, 2, 3]);
  });
});
