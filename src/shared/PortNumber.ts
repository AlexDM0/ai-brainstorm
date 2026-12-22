export const DEFAULT_PORT = 4400;

const HIGHEST_PORT = 65_535;

/** The port that a text names, or null when it names none. */
export function portNumberIn(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const port = Number(text);

  return port <= HIGHEST_PORT ? port : null;
}

export function notAPortSentence(text: string): string {
  return `"${text}" is not a port: give a whole number from 0 to ${HIGHEST_PORT}.`;
}
