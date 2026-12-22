/** The source with a line feed for each Windows line end, so that a line is the same whichever editor it comes from. */
export function withLineFeeds(source: string): string {
  return source.replaceAll('\r\n', '\n');
}
