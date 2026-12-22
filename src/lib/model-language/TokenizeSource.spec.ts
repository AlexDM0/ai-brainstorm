import { describe, expect, test } from 'bun:test';
import { tokenizeSource } from './TokenizeSource.ts';

/** Words with commas between them are entries in an enum and a sentence elsewhere; a real sentence stays one in an enum too. */

function linesSaidIn(source: string): number[] {
  return tokenizeSource(source).flatMap((tokens, line) => (tokens.some(({ kind }) => kind === 'said') ? [line] : []));
}

describe('tokenizeSource', () => {
  test.each([
    'enum Color {\n  Red, Green, Blue\n}',
    'export enum Color\n{\n  Red, Green, Blue, // the main ones\n  Pink, White, Black }',
    'enum Color { Red,\n  Green, Blue, White = "w", Black = -1\n}',
    'enum Color {\n  type, Green, Blue\n  Pink, White, Black\n}',
    'interface Run {} enum Color {\n  Red, Green, Blue = 1 << 2\n}',
    'enum Color {\n  Red, Green, Blue = Other.Red\n  Pink, White, Mixed = (Pink | White) + 1\n}',
  ])('reads the entries in %j', (source) => {
    expect(linesSaidIn(source)).toEqual([]);
  });

  test.each(['a color has a name', 'Red, green and blue', 'Red, Green, Blue are the main ones', 'red, green, blue.', 'Red Green Blue', 'Red, green, blue = the primary colors', 'Red, green, blue = primary.', 'Red, green, blue = 3 colors', "Red, green, blue = don't mix"])('takes %j for a sentence in an enum', (sentence) => {
    expect(linesSaidIn(`enum Color {\n  ${sentence}\n}`)).toEqual([1]);
  });

  test.each(['interface Run {', 'enum Color { Red }', 'enum Color {\n}\n', 'enum Color {\ninterface Run {', 'enum Color {\ntype Run = {', '// enum Color {'])('takes words with commas for a sentence below %j', (above) => {
    expect(linesSaidIn(`${above}\nstages, runs, lessons`)).toEqual([above.split('\n').length]);
  });
});
