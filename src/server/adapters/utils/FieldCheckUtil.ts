import type { ExpectedValue, FieldProblem, JsonValue } from '../@types/FieldCheckTypes.ts';

/** Looks at one value from outside; null when it can be used. */
export type FieldCheck = (value: JsonValue | undefined, field: string) => FieldProblem | null;

function checkThat(isAsExpected: (value: JsonValue) => boolean, expected: ExpectedValue): FieldCheck {
  return (value, field) => (value !== undefined && isAsExpected(value) ? null : { field, expected });
}

const text = checkThat((value) => String(value) === value, { kind: 'text' });

const number = checkThat((value) => Number.isFinite(value), { kind: 'number' });

const wholeNumber = checkThat((value) => Number.isSafeInteger(value) && Number(value) >= 0, { kind: 'wholeNumber' });

const trueOrFalse = checkThat((value) => value === true || value === false, { kind: 'trueOrFalse' });

function oneOf(values: readonly string[]): FieldCheck {
  return checkThat((value) => values.some((allowed) => allowed === value), { kind: 'oneOf', values });
}

/** Takes a field that is not there, but no null. */
function absentOr(check: FieldCheck): FieldCheck {
  return (value, field) => (value === undefined ? null : check(value, field));
}

/** Takes a field that is not there, and null for an empty one. */
function optional(check: FieldCheck): FieldCheck {
  return (value, field) => (value === undefined || value === null ? null : check(value, field));
}

function listOf(check: FieldCheck): FieldCheck {
  return (value, field) => {
    if (!Array.isArray(value)) return { field, expected: { kind: 'list' } };

    for (const [index, item] of value.entries()) {
      const problem = check(item, `${field}[${index}]`);

      if (problem) return problem;
    }

    return null;
  };
}

/** Fields without a check are left alone, so more than the application knows is no problem. */
function objectWith(checks: Record<string, FieldCheck>): FieldCheck {
  return (value, field) => {
    if (!(value instanceof Object) || Array.isArray(value)) return { field, expected: { kind: 'object' } };

    for (const [name, check] of Object.entries(checks)) {
      const problem = check(Object.hasOwn(value, name) ? value[name] : undefined, field ? `${field}.${name}` : name);

      if (problem) return problem;
    }

    return null;
  };
}

/** Checks for JSON from outside, which report the first field that is not as expected. */
export const FieldCheckUtil = { text, number, wholeNumber, trueOrFalse, oneOf, absentOr, optional, listOf, objectWith } as const;
