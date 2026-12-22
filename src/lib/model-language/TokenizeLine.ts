import type { Token, TokenKind } from './@types/ModelLanguageTypes.ts';
import { VOCABULARY } from './constants/Vocabulary.ts';

const TOKEN_PATTERN =
  /(?<space>\s+)|(?<comment>\/\/.*)|(?<literal>"[^"]*"|'[^']*'|\d+(?:\.\d+)?)|(?<unclosed>["'].*)|(?<word>[\p{L}_$][\p{L}\p{M}\p{N}_$]*)|(?<punctuation>.)/gu;

const THREE_WORDS_IN_A_ROW = /^\p{L}[\p{L}\p{M}\p{N}_'’-]*(?:[,.]?\s+[\p{L}\p{M}\p{N}_'’-]+){2}/u;
const TOKEN_KINDS: readonly TokenKind[] = ['space', 'comment', 'literal', 'unclosed', 'word', 'punctuation'];

/** The texts of the tokens always join up to the line again. A dictated sentence is one `said` token. */
export function tokenizeLine(lineText: string, line: number): Token[] {
  if (isDictated(lineText)) return [{ text: lineText, kind: 'said', line, start: 0 }];

  return [...lineText.matchAll(TOKEN_PATTERN)].map((match) => ({
    text:  match[0],
    kind:  TOKEN_KINDS.find((kind) => match.groups?.[kind] !== undefined) ?? 'punctuation',
    line,
    start: match.index,
  }));
}

function isDictated(lineText: string): boolean {
  const trimmed = lineText.trim();
  const [firstWord = ''] = trimmed.split(/\s+/, 1);

  return THREE_WORDS_IN_A_ROW.test(trimmed) && !VOCABULARY.keywords.has(firstWord);
}
