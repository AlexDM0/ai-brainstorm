const DECLARATION = /^\s*(?:export\s+)?(?:interface|type|enum)\s+([\p{L}_$][\p{L}\p{M}\p{N}_$]*)/u;

/** The name that the first line of a model declares: `Lesson` for `interface Lesson {`. Null for any other line. */
export function declaredName(text: string): string | null {
  return DECLARATION.exec(text)?.[1] ?? null;
}
