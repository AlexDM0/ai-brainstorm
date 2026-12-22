import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { renderAroundFocus } from './FieldFocus.ts';

/** Every change of the board replaces the fields, and a caret that jumps to the end puts the next words in the wrong place. */

const pageDocument = globalThis.document;

class FakeField {
  readonly dataset:   { draftKey: string };
  scrollTop = 0;
  selectionDirection: string | null = 'none';

  constructor(draftKey: string, public selectionStart: number | null = 0, public selectionEnd: number | null = 0) {
    this.dataset = { draftKey };
  }

  focus(): void {
    moveFocusTo(this);
  }

  setSelectionRange(start: number, end: number, direction: string): void {
    if (this.selectionStart === null) throw new Error('This field has no caret');
    Object.assign(this, { selectionStart: start, selectionEnd: end, selectionDirection: direction });
  }
}

let activeElement: FakeField | null;

function moveFocusTo(field: FakeField): void {
  activeElement = field;
}

function renderFrom(before: FakeField[], after: FakeField[]): void {
  let shown = before;
  // The view is asked for its fields only.
  const container = Object.assign(Object.create(null), { querySelectorAll: () => shown });
  renderAroundFocus(container, () => {
    shown = after;

    if (activeElement && before.includes(activeElement)) activeElement = null;
  });
}

beforeEach(() => {
  activeElement = null;
  Object.assign(globalThis, { document: { get activeElement() { return activeElement; } } });
});

afterEach(() => {
  Object.assign(globalThis, { document: pageDocument });
});

describe('renderAroundFocus', () => {
  test('puts the selection back in the new field, its direction and scroll included', () => {
    const typedIn = Object.assign(new FakeField('other-D1', 3, 7), { selectionDirection: 'backward', scrollTop: 40 });
    const replacement = new FakeField('other-D1', 12, 12);
    typedIn.focus();
    renderFrom([typedIn], [new FakeField('other-D2'), replacement]);

    expect(activeElement).toBe(replacement);
    expect(replacement).toMatchObject({ selectionStart: 3, selectionEnd: 7, selectionDirection: 'backward', scrollTop: 40 });
  });

  test('keeps the focus on a checkbox, which has no caret', () => {
    const box = new FakeField('assumption', null, null);
    const replacement = new FakeField('assumption', null, null);
    box.focus();
    renderFrom([box], [replacement]);

    expect(activeElement).toBe(replacement);
  });

  test('takes no focus for a field that User was not in, or that is gone', () => {
    renderFrom([new FakeField('other-D1')], [new FakeField('other-D1')]);

    expect(activeElement).toBeNull();
    const typedIn = new FakeField('other-D1');
    typedIn.focus();
    renderFrom([typedIn], [new FakeField('other-D2')]);

    expect(activeElement).toBeNull();
  });
});
