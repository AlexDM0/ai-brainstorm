import type { Token } from '../../lib/model-language/ModelLanguageInterface.ts';
import { escapeHtml } from '../markup.ts';

/** One line of code in its colours. It holds the same characters as the source, so it wraps as the source does. */
export function codeMarkup(tokens: Token[]): string {
  return tokens
    .map((token) => (token.kind === 'space' ? escapeHtml(token.text) : `<span class="token token-${token.kind}${token.issue ? ` token-${token.issue}` : ''}">${escapeHtml(token.text)}</span>`))
    .join('');
}
