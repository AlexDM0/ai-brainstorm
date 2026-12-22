import type { Action, Author } from '../../../shared/board.ts';
import { BoardActionError } from '../../transaction/BoardActionError.ts';
import type { JsonValue } from '../@types/FieldCheckTypes.ts';
import { problemWords } from '../ProblemWords.ts';
import { problemInAction } from './CheckAction.ts';

export interface ActionRequest {
  actor:   Author;
  actions: Action[];
}

/** Reads the body of a request for changes. Every value that comes through has the type that the actions count on. */
export function readActionRequest(body: JsonValue): ActionRequest {
  if (Array.isArray(body)) return { actor: 'claude', actions: actionsIn(body) };

  if (!(body instanceof Object)) throw new BoardActionError('The body must be an action, a list of actions, or an object with "actions"');

  if (!Object.hasOwn(body, 'actions')) return { actor: 'claude', actions: actionsIn([body]) };

  if (!Array.isArray(body.actions)) throw new BoardActionError(problemWords({ field: 'actions', expected: { kind: 'list' } }));

  return { actor: body.actor === 'owner' ? 'owner' : 'claude', actions: actionsIn(body.actions) };
}

function actionsIn(values: JsonValue[]): Action[] {
  for (const [index, value] of values.entries()) {
    if (value === null) throw new BoardActionError(problemWords({ field: `actions[${index}]`, expected: { kind: 'object' } }));
    const problem = value instanceof Object && !Array.isArray(value) ? problemInAction(value) : null;

    if (problem) throw new BoardActionError(problemWords(problem));
  }

  // SAFETY: the types of the fields are checked above, and the actions refuse a missing one and a type that does not exist.
  return values as Action[];
}
