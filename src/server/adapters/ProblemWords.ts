import type { ExpectedValue, FieldProblem } from './@types/FieldCheckTypes.ts';

/** Says what a field must hold: `"label" must be a text`. */
export function problemWords({ field, expected }: FieldProblem): string {
  return `"${field}" must be ${expectedWords(expected)}`;
}

function expectedWords(expected: ExpectedValue): string {
  switch (expected.kind) {
    case 'text': return 'a text';

    case 'wholeNumber': return 'a whole number from 0';

    case 'number': return 'a number';

    case 'trueOrFalse': return 'true or false';

    case 'list': return 'a list';

    case 'object': return 'an object';

    case 'oneOf': return `one of ${expected.values.map((value) => `"${value}"`).join(', ')}`;
  }
}
