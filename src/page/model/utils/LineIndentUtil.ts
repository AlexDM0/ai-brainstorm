const INDENT = '  ';
const ONE_INDENT = /^(?: {1,2}|\t)/;

/** The whole lines a selection touches, as they become, and where the selection then lies. */
export interface LineEdit {
  start:          number;
  end:            number;
  text:           string;
  selectionStart: number;
  selectionEnd:   number;
}

function editLines(text: string, selectionStart: number, selectionEnd: number, changeLine: (line: string) => string): LineEdit {
  const start = text.slice(0, selectionStart).lastIndexOf('\n') + 1;
  // A selection that ends at the start of a line does not hold that line.
  const lastSelected = selectionEnd > selectionStart && text[selectionEnd - 1] === '\n' ? selectionEnd - 1 : selectionEnd;
  const nextLineBreak = text.indexOf('\n', lastSelected);
  const end = nextLineBreak < 0 ? text.length : nextLineBreak;
  const lines = text.slice(start, end).split('\n');
  const changed = lines.map(changeLine);
  const edit = { start, end, text: changed.join('\n'), selectionStart, selectionEnd };
  let lineStart = start;

  for (const [index, line] of lines.entries()) {
    const growth = (changed[index] ?? '').length - line.length;

    if (selectionStart > lineStart) edit.selectionStart += Math.max(growth, lineStart - selectionStart);

    if (selectionEnd > lineStart) edit.selectionEnd += Math.max(growth, lineStart - selectionEnd);
    lineStart += line.length + 1;
  }

  return edit;
}

function indented(text: string, selectionStart: number, selectionEnd: number): LineEdit {
  return editLines(text, selectionStart, selectionEnd, (line) => (line ? `${INDENT}${line}` : line));
}

function outdented(text: string, selectionStart: number, selectionEnd: number): LineEdit {
  return editLines(text, selectionStart, selectionEnd, (line) => line.replace(ONE_INDENT, ''));
}

/** Indents the lines of a selection, or takes one indent off. */
export const LineIndentUtil = { INDENT, indented, outdented } as const;
