import { afterEach, beforeEach, expect, test } from 'bun:test';
import { openRenameField } from './RenameField.ts';

/** What User types is lost when the field closes, so only User may close it: a switch of windows does not. */

const pageDocument = globalThis.document;

class FakeField extends EventTarget {
  value = 'Token cost';
  focus(): void {}
  select(): void {}
}

let field: FakeField;
let activeElement: FakeField | null;
let outcomes: string[];

beforeEach(() => {
  field = new FakeField();
  activeElement = field;
  outcomes = [];
  Object.assign(globalThis, { document: { createElement: () => field, get activeElement() { return activeElement; } } });

  // The field asks a balloon for its label and its classes only.
  const balloon = Object.assign(Object.create(null), { querySelector: () => ({ textContent: 'Token cost', replaceWith: () => {} }), classList: { add: () => {}, remove: () => {} } });
  openRenameField(balloon, { onCommit: (label) => outcomes.push(`commit ${label}`), onCancel: () => outcomes.push('cancel') });
});

afterEach(() => {
  Object.assign(globalThis, { document: pageDocument });
});

function press(key: string): void {
  field.dispatchEvent(Object.assign(new Event('keydown'), { key }));
}

test('stays open when User goes to another window, and still commits after', () => {
  field.dispatchEvent(new Event('blur'));
  expect(outcomes).toEqual([]);

  field.value = 'Token spend';
  press('Enter');
  expect(outcomes).toEqual(['commit Token spend']);
});

test('cancels when User goes elsewhere on the page', () => {
  activeElement = null;
  field.dispatchEvent(new Event('blur'));

  expect(outcomes).toEqual(['cancel']);
});

test('cancels once with Escape, also when the field then loses the focus', () => {
  press('Escape');
  activeElement = null;
  field.dispatchEvent(new Event('blur'));

  expect(outcomes).toEqual(['cancel']);
});
