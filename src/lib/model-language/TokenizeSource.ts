import type { Token } from './@types/ModelLanguageTypes.ts';
import { VOCABULARY } from './constants/Vocabulary.ts';
import { tokenizeLine } from './TokenizeLine.ts';

type Place = 'elsewhere' | 'beforeEntries' | 'inEntries';

/** The tokens of each line, read knowing which lines are in an enum: `Red, Green, Blue` are entries there and words anywhere else. */
export function tokenizeSource(source: string): Token[][] {
  let place: Place = 'elsewhere';

  return source.split('\n').map((lineText, line) => {
    const tokens = tokenizeLine(lineText, line, place === 'inEntries');

    place = placeAfter(place, tokens);

    return tokens;
  });
}

function placeAfter(before: Place, tokens: Token[]): Place {
  const read = tokens.filter(({ kind }) => kind !== 'space' && kind !== 'comment');
  let place = before;

  for (const [index, { text, kind }] of read.entries()) {
    if (kind === 'word' && VOCABULARY.declarationKeywords.has(text) && startsDeclaration(text, read[index + 1], read[index + 2])) place = text === 'enum' ? 'beforeEntries' : 'elsewhere';
    else if (text === '{' && place === 'beforeEntries') place = 'inEntries';
    else if (text === '}') place = 'elsewhere';
  }

  return place;
}

/** An entry or a field may be called `type` too. */
function startsDeclaration(keyword: string, name: Token | undefined, following: Token | undefined): boolean {
  return name?.kind === 'word' && (keyword !== 'type' || following?.text === '=');
}
