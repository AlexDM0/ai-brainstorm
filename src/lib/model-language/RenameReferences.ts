import { tokenizeSource } from './TokenizeSource.ts';

const DOTTED_NAME = /(?<![\p{L}\p{M}\p{N}_$.])[\p{L}_$][\p{L}\p{M}\p{N}_$]*(?=\s*\.\s*[\p{L}_$])/gu;
const QUOTED_KINDS = new Set(['literal', 'unclosed']);

/** Rewrites `Old.Lesson` to `New.Lesson`, in comments and dictated sentences too, but never inside quotes. */
export function renameReferences(source: string, oldCodeName: string, newCodeName: string): string {
  const rename = (text: string) => text.replace(DOTTED_NAME, (name) => (name === oldCodeName ? newCodeName : name));

  return tokenizeSource(source).map((tokens) => {
    let renamed = '';
    let unquoted = '';

    for (const { text, kind } of tokens) {
      if (!QUOTED_KINDS.has(kind)) {
        unquoted += text;
        continue;
      }

      renamed += rename(unquoted) + text;
      unquoted = '';
    }

    return renamed + rename(unquoted);
  }).join('\n');
}
