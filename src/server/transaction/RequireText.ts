import { BoardActionError } from './BoardActionError.ts';

/** A request may leave any text out, or send an empty one. */
export function requireText(value: string | null | undefined, fieldName: string): string {
  const text = value?.trim() ?? '';

  if (text === '') throw new BoardActionError(`"${fieldName}" must be a non-empty text`);

  return text;
}
