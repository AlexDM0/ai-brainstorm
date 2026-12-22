import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { focusKeysFor, giveFocusKeys, renderAroundFocus } from './FieldFocus.ts';

/** Every change of the board replaces the fields and the buttons. A caret that jumps to the end puts the next words in the wrong place, and a focus that lands on another button lets Enter press that one. */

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

class FakeButton {
  readonly dataset: { focusKey: string };

  constructor(focusKey: string) {
    this.dataset = { focusKey };
  }

  focus(): void {
    moveFocusTo(this);
  }
}

type FakeElement = FakeField | FakeButton;

let activeElement: FakeElement | null;

function moveFocusTo(element: FakeElement): void {
  activeElement = element;
}

function renderFrom(before: FakeElement[], after: FakeElement[]): void {
  let shown = before;

  const container = Object.assign(Object.create(null), {
    querySelectorAll: (selector: string) => {
      if (selector === '[data-draft-key]') return shown.filter((element) => 'draftKey' in element.dataset);

      if (selector === '[data-focus-key]') return shown.filter((element) => 'focusKey' in element.dataset);
      throw new Error(`The view is not asked for ${selector}`);
    },
  });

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

  test('keeps the focus on a button or a card, at whatever place it comes back', () => {
    const button = new FakeButton('option D1 B');
    const replacement = new FakeButton('option D1 B');
    button.focus();
    renderFrom([button], [new FakeField('option D1 B'), new FakeButton('option D1 A'), replacement]);

    expect(activeElement).toBe(replacement);
  });

  test('gives the focus of a button that is gone to nothing else', () => {
    const button = new FakeButton('option D1 B');
    button.focus();
    renderFrom([button], [new FakeButton('option D2 B'), new FakeField('option D1 B')]);

    expect(activeElement).toBeNull();
  });
});

describe('focusKeysFor', () => {
  test('gives equal names different keys, also when a name looks like a numbered one', () => {
    const focusKeys = focusKeysFor(['Costs', 'Costs', 'Costs 1/2', 'Risks']);

    expect(new Set(focusKeys).size).toBe(4);
  });

  test('keeps the key of a name when another name comes before it', () => {
    expect(focusKeysFor(['Risks', 'Costs'])[1]).toBe(focusKeysFor(['Costs'])[0]!);
  });

  test('leaves no key of equal names in use once one of them is gone', () => {
    const [remaining] = focusKeysFor(['Costs']);

    expect(focusKeysFor(['Costs', 'Costs'])).not.toContain(remaining);
  });
});

describe('giveFocusKeys', () => {
  test('puts on each element the key of its name', () => {
    const buttons = [new FakeButton(''), new FakeButton('')];
    giveFocusKeys(buttons, () => 'Costs');

    expect(buttons.map((button) => button.dataset.focusKey)).toEqual(focusKeysFor(['Costs', 'Costs']));
  });
});
