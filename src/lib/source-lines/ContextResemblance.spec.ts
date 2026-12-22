import { describe, expect, test } from 'bun:test';
import { contextResemblanceOf } from './ContextResemblance.ts';

/** When a spot counts as the place of a changed line: small edits around it are fine, another block is not. */

const LINE = { text: '  minutes: number', before: ['', 'interface Stage {', '  id: string', '  model: string'] };

describe('contextResemblanceOf', () => {
  test('is exact when the whole context is right above', () => {
    expect(contextResemblanceOf(LINE, ['}', ...LINE.before], true)?.exact).toBe(true);
  });

  test('scores lower the more lines were typed between', () => {
    const near = contextResemblanceOf(LINE, [...LINE.before, '  a: string'], true)?.score ?? 0;
    const far = contextResemblanceOf(LINE, [...LINE.before, '  a: string', '  b: string'], true)?.score ?? 0;

    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
  });

  test('refuses a spot in the next model', () => {
    expect(contextResemblanceOf(LINE, [...LINE.before, '}', '', 'interface Other {'], true)).toBeNull();
  });

  test('refuses a model that shares only one field', () => {
    expect(contextResemblanceOf(LINE, ['', 'interface Lesson {', '  id: string'], true)).toBeNull();
  });

  test('knows the model by its name past many lines typed at its start', () => {
    const typed = Array.from({ length: 6 }, (_, index) => `  field${index}: string`);

    expect(contextResemblanceOf(LINE, ['interface Stage {', ...typed, '  model: string'], false)).not.toBeNull();
    expect(contextResemblanceOf(LINE, ['interface Other {', ...typed, '  model: string'], false)).toBeNull();
  });

  test('takes a model with another name for the same one only when it starts with the same fields', () => {
    expect(contextResemblanceOf(LINE, ['}', '', 'interface Step {', '  id: string', '  model: string'], false)).not.toBeNull();
    expect(contextResemblanceOf(LINE, ['}', '', 'interface Step {', '  key: string', '  id: string', '  model: string'], false)).toBeNull();
  });

  test('knows a line without context by the start of the source', () => {
    expect(contextResemblanceOf({ text: 'a', before: [] }, [], true)?.exact).toBe(true);
    expect(contextResemblanceOf({ text: 'a', before: [] }, ['interface Other {'], true)).toBeNull();
  });
});
