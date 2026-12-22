import { expect, test } from 'bun:test';
import type { Issue, Token } from './@types/ModelLanguageTypes.ts';
import { reportIssue } from './ReportIssue.ts';

/** One token can get several issues; the worst of them decides its mark. */

test('lists every issue and lets the error mark the token', () => {
  const token: Token = { text: 'Lesson', kind: 'reference', line: 2, start: 4 };
  const issues: Issue[] = [];

  reportIssue(issues, token, { kind: 'nestedTooDeep' });
  reportIssue(issues, token, { kind: 'notModelledYet', name: 'Lesson' }, 'hint');

  expect(issues.map(({ line, start, end, level }) => [line, start, end, level])).toEqual([[2, 4, 10, 'error'], [2, 4, 10, 'hint']]);
  expect(token.issue).toBe('error');
});
