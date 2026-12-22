import type { Token, TokenKind } from './@types/ModelLanguageTypes.ts';
import { VOCABULARY } from './constants/Vocabulary.ts';

const TOKEN_PATTERN =
  /(?<space>\s+)|(?<comment>\/\/.*)|(?<literal>"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|-?\d+(?:\.\d+)?)|(?<unclosed>["'].*)|(?<word>[\p{L}_$][\p{L}\p{M}\p{N}_$]*)|(?<punctuation>.)/gu;

const THREE_WORDS_IN_A_ROW = /^\p{L}[\p{L}\p{M}\p{N}_'’-]*(?:[,.]?\s+[\p{L}\p{M}\p{N}_'’-]+){2}/u;
const TOKEN_KINDS: readonly TokenKind[] = ['space', 'comment', 'literal', 'unclosed', 'word', 'punctuation'];

/** An entry as the kinds of its tokens, with punctuation as itself: `Blue = 1 << 2` is `word = literal < < literal`. Only a sentence has two words in a row, or a full stop. */
const ENTRY = /^(?:word|literal)(?: =(?: (?!(?:word|literal) word\b|word unclosed)\S+)+(?<! \.))?$/;

/** The texts of the tokens always join up to the line again. A dictated sentence is one `said` token. */
export function tokenizeLine(lineText: string, line: number, isInEnum = false): Token[] {
  const tokens = [...lineText.matchAll(TOKEN_PATTERN)].map((match): Token => ({
    text:  match[0],
    kind:  TOKEN_KINDS.find((kind) => match.groups?.[kind] !== undefined) ?? 'punctuation',
    line,
    start: match.index,
  }));

  return isDictated(lineText) && !(isInEnum && listsEntries(tokens)) ? [{ text: lineText, kind: 'said', line, start: 0 }] : tokens;
}

function listsEntries(tokens: Token[]): boolean {
  const kinds = tokens.flatMap(({ kind, text }) => (kind === 'space' || kind === 'comment' ? [] : [kind === 'punctuation' ? text : kind])).join(' ');
  const entries = kinds.replace(/ \}.*$/, '').replace(/ [,;]$/, '');

  return entries.split(' , ').every((entry) => ENTRY.test(entry));
}

function isDictated(lineText: string): boolean {
  const trimmed = lineText.trim();
  const [firstWord = ''] = trimmed.split(/\s+/, 1);

  return THREE_WORDS_IN_A_ROW.test(trimmed) && !VOCABULARY.keywords.has(firstWord);
}
