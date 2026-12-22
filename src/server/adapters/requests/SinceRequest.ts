import { BoardActionError } from '../../transaction/BoardActionError.ts';
import { problemWords } from '../ProblemWords.ts';
import { FieldCheckUtil } from '../utils/FieldCheckUtil.ts';

/** The revision in `?since=`, as a request brings it in. */
export function readSince(text: string): number {
  const since = /^\d+$/.test(text) ? Number(text) : Number.NaN;
  const problem = FieldCheckUtil.wholeNumber(since, 'since');

  if (problem) throw new BoardActionError(problemWords(problem));

  return since;
}
