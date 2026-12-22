import { describe, expect, test } from 'bun:test';
import type { SketchChange, SketchChangeState } from '../../shared/board.ts';
import { changeEntryMarkup, changeLineMarkup } from './ChangeMarkup.ts';

/** Only a proposal can be answered. What User said and what Claude made of it are shown as text, whatever they hold. */

function changeIn(state: SketchChangeState, texts: Partial<SketchChange> = {}): SketchChange {
  return { id: 'M1', said: 'Time is per stage', about: null, state, result: state === 'waiting' ? null : 'Moves minutes', added: [], removed: [], ...texts };
}

const buttonsOf = (markup: string) => [...markup.matchAll(/data-action="(\w+)" data-change="([^"]*)"/g)].map(([, action, change]) => `${action} ${change}`);

const STATES: SketchChangeState[] = ['waiting', 'proposed', 'kept', 'undone'];

describe('change markup', () => {
  test('lets User answer a proposal, and nothing else', () => {
    for (const markupOf of [changeLineMarkup, (change: SketchChange) => changeEntryMarkup(change, [])]) {
      expect(STATES.map((state) => buttonsOf(markupOf(changeIn(state))))).toEqual([[], ['keepChange M1', 'undoChange M1'], [], []]);
    }
  });

  test('shows how a change stands', () => {
    const [waiting, proposed, kept, undone] = STATES.map((state) => changeEntryMarkup(changeIn(state), []));
    expect(waiting).toContain('spinner');
    expect(proposed).toContain('Moves minutes');
    expect(kept).toContain('change-kept');
    expect(undone).toContain('Undone');
    expect(undone).not.toContain('Moves minutes');
  });

  test('leaves out the part of User when Claude proposed by itself', () => {
    expect(changeEntryMarkup(changeIn('proposed', { said: null }), [])).not.toContain('change-said');
  });

  test('shows words, result and lines as text', () => {
    const hostile = '<img src=x onerror="alert(1)">';
    const change = changeIn('proposed', { id: '"><i>', said: hostile, result: hostile });
    const markup = changeEntryMarkup(change, [{ kind: 'added', modelName: 'Run', text: hostile, fieldCount: 0 }, { kind: 'removed', modelName: null, text: hostile, fieldCount: 0 }]);
    expect(markup).not.toMatch(/<img|<i>/);
    expect(markup.split('&#60;img src=x onerror=&#34;alert(1)&#34;&#62;')).toHaveLength(5);
    expect(changeLineMarkup(change)).not.toMatch(/<img|<i>/);
  });
});
