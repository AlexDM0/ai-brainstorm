import { describe, expect, test } from 'bun:test';
import { applyFix } from './ApplyFix.ts';
import { parseSketch } from './ParseSketch.ts';

/** Every fix that is offered takes its issue away; a fix for a line that is gone changes nothing. */

const ELSEWHERE = [{ id: 'loop', name: 'Learning loop', codeName: 'LearningLoop', modelNames: ['Lesson'] }];

describe('applyFix', () => {
  test.each([
    ['interface A {\n  loops number\n}', 'interface A {\n  loops: number\n}'],
    ['interface A {\n  loops? number // each\n}', 'interface A {\n  loops?: number // each\n}'],
    ['interface A {\n  a: string // last', 'interface A {\n  a: string // last\n}'],
    ['type A {\n  a: string\n}', 'type A = {\n  a: string\n}'],
    ['interface A = {\n  a: string\n}', 'interface A {\n  a: string\n}'],
    ['type A = strng | null', 'type A = string | null'],
    ['type A = Lesson[]', 'type A = LearningLoop.Lesson[]'],
    ['type A = Person\n', 'type A = Person\n\ninterface Person {\n  \n}'],
  ])('mends %j', (source, mended) => {
    const [fix] = parseSketch(source, ELSEWHERE).issues[0]?.fixes ?? [];

    expect(fix && applyFix(source, fix)).toBe(mended);
    expect(parseSketch(mended, ELSEWHERE).issues).toEqual([]);
  });

  test('changes nothing when its line is gone', () => {
    expect(applyFix('a', { kind: 'addColon', edit: { line: 4, start: 1, end: 1, text: ':' } })).toBe('a');
  });
});
