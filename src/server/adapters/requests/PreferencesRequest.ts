import { BoardActionError } from '../../transaction/BoardActionError.ts';
import type { JsonValue } from '../@types/FieldCheckTypes.ts';

/** What a request asks to change; what a preference may be is up to the file that keeps it. */
export function readPreferencesRequest(body: JsonValue): { theme?: JsonValue } {
  if (!(body instanceof Object) || Array.isArray(body)) throw new BoardActionError('The body must be an object with preferences');

  return body;
}
