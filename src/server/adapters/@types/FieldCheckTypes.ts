export type JsonValue = string | number | boolean | null | JsonValue[] | { [field: string]: JsonValue };

/** What a field from outside has to hold. */
export type ExpectedValue =
  | { kind: 'text' | 'wholeNumber' | 'number' | 'trueOrFalse' | 'list' | 'object' }
  | { kind: 'oneOf'; values: readonly string[] };

/** The first field that cannot be used; the path is written as in code, such as `ideas[2].label`. */
export interface FieldProblem {
  field:    string;
  expected: ExpectedValue;
}
