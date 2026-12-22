import type { Author } from '../../shared/board.ts';

/** Text that turns into an element, or into an attribute with a script, wherever a value goes into markup unescaped. */
export const HOSTILE_TEXT = `x" onpointerenter="alert(1)"><img src=x onerror='alert(1)'>`;

/** A board file is JSON, and the author in it is not checked. */
export const HOSTILE_AUTHOR: Author = JSON.parse(JSON.stringify(HOSTILE_TEXT));

/** Whether the text reached the markup as markup: escaped, neither its tag nor its closing quote is left. */
export function hostileTextIsLive(markup: string): boolean {
  return markup.includes('<img') || markup.includes('x" onpointerenter');
}
