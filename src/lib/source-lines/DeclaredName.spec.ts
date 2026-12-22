import { describe, expect, test } from 'bun:test';
import { declaredName } from './DeclaredName.ts';

/** Which lines start a model, and under what name; a field may be called `type` too. */

describe('declaredName', () => {
  test.each([
    ['interface Lesson {', 'Lesson'],
    ['export type Outcome = "merged"', 'Outcome'],
    ['  enum Stage{', 'Stage'],
    ['interface Één {', 'Één'],
    ['type $_2 = string', '$_2'],
  ])('reads the name in %j', (text, name) => {
    expect(declaredName(text)).toBe(name);
  });

  test.each(['  type: string', '}', '', 'interface', 'interface {', '  interfaceName: string', '// interface Lesson {'])('finds none in %j', (text) => {
    expect(declaredName(text)).toBeNull();
  });
});
