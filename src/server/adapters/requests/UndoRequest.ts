import { BoardActionError } from '../../transaction/BoardActionError.ts';
import type { JsonValue } from '../@types/FieldCheckTypes.ts';
import { problemWords } from '../ProblemWords.ts';
import { FieldCheckUtil } from '../utils/FieldCheckUtil.ts';

/** The revision of the change that a request wants undone; undefined for the last one. An empty body asks for that too. */
export function readUndoRequest(text: string): number | undefined {
  const body: JsonValue = text.trim() === '' ? {} : JSON.parse(text);

  if (!(body instanceof Object) || Array.isArray(body)) throw new BoardActionError('The body must be an object, with a "revision" or empty');
  const revision = Object.hasOwn(body, 'revision') ? body.revision : undefined;
  const problem = FieldCheckUtil.absentOr(FieldCheckUtil.wholeNumber)(revision, 'revision');

  if (problem) throw new BoardActionError(problemWords(problem));

  return revision === undefined ? undefined : Number(revision);
}
