/** A watcher prints one line per request, so dictated text loses its line breaks. The next-line character is no white space to a pattern. */
export function onOneLine(text: string): string {
  return text.replace(/[\s\u0085]+/g, ' ').trim();
}
