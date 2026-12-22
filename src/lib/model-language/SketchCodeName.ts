/** The name a sketch goes by in code: `Learning loop` is `LearningLoop`. Empty when the name holds no letters or digits. */
export function sketchCodeName(name: string): string {
  const joined = name
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .map((word) => word.slice(0, 1).toUpperCase() + word.slice(1))
    .join('');

  return /^[\p{M}\p{N}]/u.test(joined) ? `Sketch${joined}` : joined;
}
