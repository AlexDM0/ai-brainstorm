import type { SourceRange } from '../../lib/model-language/ModelLanguageInterface.ts';
import type { ChangedFragment } from './ChangedFragment.ts';

export interface FragmentText {
  text:  string;
  /** The changed lines it was taken from. */
  lines: number[];
}

/** What changed of a field or a model, on one line. The fields told on their own are left out: `source: { … }`. */
export function fragmentText(range: SourceRange, toldApart: SourceRange[], fragment: ChangedFragment): FragmentText {
  const [first] = toldApart;
  const end = endWithComment(range, fragment);

  if (!first) return textBetween({ ...range, end }, fragment);
  const last = toldApart.reduce((latest, other) => (other.endLine > latest.endLine || (other.endLine === latest.endLine && other.end > latest.end) ? other : latest));
  const opening = textBetween({ ...range, endLine: range.line, end: first.line === range.line ? first.start : Infinity }, fragment);
  const closing = textBetween({ line: range.endLine, start: last.endLine === range.endLine ? endWithComment(last, fragment) : 0, endLine: range.endLine, end }, fragment);
  const closingText = closing.text.replace(/^[\s,;]+/, '');

  return { text: closingText ? `${opening.text} … ${closingText}` : opening.text, lines: [...opening.lines, ...closing.lines] };
}

function textBetween({ line, start, endLine, end }: SourceRange, { lines, changedLines }: ChangedFragment): FragmentText {
  const parts = lines.slice(line, endLine + 1).flatMap((lineText, index) => {
    const text = lineText.slice(index === 0 ? start : 0, line + index === endLine ? end : undefined).trim();

    return text && changedLines.has(line + index) ? [{ text, line: line + index }] : [];
  });

  return { text: parts.map(({ text }) => text).join(' '), lines: parts.map((part) => part.line) };
}

/** A comment belongs to what is directly before it. */
function endWithComment({ endLine, end }: SourceRange, { parsed }: ChangedFragment): number {
  const next = parsed.lines[endLine]?.find(({ start, kind, text }) => start >= end && kind !== 'space' && text !== ',' && text !== ';');

  return next?.kind === 'comment' ? next.start + next.text.length : end;
}
