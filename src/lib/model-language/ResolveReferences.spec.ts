import { describe, expect, test } from 'bun:test';
import type { Issue, Token } from './@types/ModelLanguageTypes.ts';
import { resolveReferences } from './ResolveReferences.ts';

/** When an unknown name is a typing error, and when it is a model that is still to come. */

function issueFor(name: string, modelNames: string[] = []): Issue | undefined {
  const reference: Token = { text: name, kind: 'reference', line: 0, start: 0 };
  const issues: Issue[] = [];

  resolveReferences([reference], modelNames.map((modelName) => ({ name: modelName, line: 0, endLine: 0, fieldCount: 0 })), [], issues);

  return issues[0];
}

describe('resolveReferences', () => {
  test.each([['strng', 'string'], ['String', 'string'], ['Lessons', 'Lesson'], ['LesonEvnt', 'LessonEvent']])('takes %s for a typing error in %s', (name, meant) => {
    expect(issueFor(name, ['Lesson', 'LessonEvent'])).toMatchObject({ level: 'error', fixes: [{ kind: 'useType', name: meant }] });
  });

  test.each(['Person', 'Ran', 'an'])('takes %s for a model to add', (name) => {
    expect(issueFor(name, ['Run'])).toMatchObject({ level: 'hint', fixes: [{ kind: 'addModel', name }] });
  });

  test('has nothing to say about a model of this sketch', () => {
    expect(issueFor('Run', ['Run'])).toBeUndefined();
  });
});
