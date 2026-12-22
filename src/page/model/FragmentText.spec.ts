import { describe, expect, test } from 'bun:test';
import { changedFragment } from './ChangedFragment.ts';
import { fragmentText } from './FragmentText.ts';

/** A field is told on one line whatever lines it takes, with its comment, and without what is told apart or did not change. */

function textOfFirstField(texts: string[], isApart: boolean) {
  const fragment = changedFragment(texts.map((text) => ({ text, before: ['interface Run {'] })));
  const [field, ...inside] = fragment.parsed.fields;

  if (!field) throw new Error('No field was read');

  return fragmentText(field, isApart ? inside : [], fragment);
}

describe('fragmentText', () => {
  test('joins the lines of one field, with the comment directly behind it', () => {
    expect(textOfFirstField(['  outcome:', '    | "merged"', '    | "reverted"; // so far'], false)).toEqual({ text: 'outcome: | "merged" | "reverted"; // so far', lines: [1, 2, 3] });
  });

  test('leaves out the fields told apart, with their comments', () => {
    expect(textOfFirstField(['  source: { // where from', '    kind: string // or none', '  }[]'], true)).toEqual({ text: 'source: { // where from … }[]', lines: [1, 3] });
  });

  test('ends where the change ends', () => {
    expect(textOfFirstField(['  source: {'], true)).toEqual({ text: 'source: {', lines: [1] });
  });
});
