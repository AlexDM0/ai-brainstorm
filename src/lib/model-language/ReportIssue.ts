import type { Fix, Issue, IssueLevel, IssueReason, Token } from './@types/ModelLanguageTypes.ts';

/** Adds the issue and marks its token; an error is never overruled by a hint. */
export function reportIssue(issues: Issue[], token: Token, reason: IssueReason, level: IssueLevel = 'error', fixes: Fix[] = []): void {
  issues.push({ line: token.line, start: token.start, end: token.start + token.text.length, reason, level, fixes });

  if (token.issue !== 'error') token.issue = level;
}
