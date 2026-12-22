import { expect, test } from 'bun:test';
import { emptyBoard } from '../../../../shared/board.ts';
import type { StoredBoard } from '../@types/BoardFileTypes.ts';
import { BoardMigrationUtil } from './BoardMigrationUtil.ts';

/** Every board that an earlier version could write becomes a board of today, and one of today stays as it is. */

const migrated = (fields: Partial<StoredBoard>) => BoardMigrationUtil.currentBoard({ revision: 3, topic: 'Example topic', ...fields });

/** `dependsOn` as an earlier version stored it, whatever the request held. */
function dependsOnFrom(stored: string): string[] | undefined {
  return migrated({ decisions: JSON.parse(`[{ "id": "D3", "title": "Editor", "dependsOn": ${stored} }]`) }).decisions[0]?.dependsOn;
}

test('a board of today stays the same, also in the order of its fields', () => {
  const board = { ...emptyBoard('Example topic'), revision: 3 };

  expect(JSON.stringify(BoardMigrationUtil.currentBoard(structuredClone(board)))).toBe(JSON.stringify(board));
});

test('a dependsOn that is one text becomes a list of the decisions it names', () => {
  expect(dependsOnFrom('"D1"')).toEqual(['D1']);
  expect(dependsOnFrom('"D1, D2"')).toEqual(['D1', 'D2']);
  expect(dependsOnFrom('"D1 and A;D12"')).toEqual(['D1', 'A', 'D12']);
  expect(dependsOnFrom('""')).toEqual([]);
});

test('a dependsOn that names no decision becomes an empty list, and keeps only the texts of a list', () => {
  for (const stored of ['null', '5', 'true', '{ "a": 1 }', '"nothing yet"']) expect(dependsOnFrom(stored)).toEqual([]);
  expect(dependsOnFrom('["D1", 5, null, ["D2"], "D7"]')).toEqual(['D1', 'D7']);
});

test('the ideas of the former Settled list return to the graph', () => {
  expect(migrated({ ideas: [{ id: 'outcomes', label: 'Outcomes', place: 'settled' }, { id: 'baseline', label: 'Baseline', place: 'parked' }] }).ideas.map((idea) => idea.place)).toEqual(['board', 'parked']);
});

test('fields that it does not know stay', () => {
  expect(BoardMigrationUtil.currentBoard(JSON.parse('{"revision":3,"topic":"Example topic","mood":"calm","links":[{"id":"l","kind":"buildsOn","from":"a","to":"b","note":"x"}]}')))
    .toMatchObject(JSON.parse('{"mood":"calm","links":[{"note":"x","revision":0}]}'));
});

test('a sketch stored with Windows line ends has line feeds, in its source and in the lines of its changes', () => {
  const stored = {
    id:       'goals',
    name:     'Goals',
    codeName: 'Goals',
    source:   'interface Goal {\r\n  text: Text\r\n}',
    changes:  [{ id: 'M1', state: 'proposed' as const, added: [{ text: '  text: Text\r', before: ['interface Goal {\r'] }], removed: [{ text: '  text: string\r', before: ['interface Goal {\r'] }] }],
  };

  expect(migrated({ sketches: [stored] }).sketches).toMatchObject([{
    source:  'interface Goal {\n  text: Text\n}',
    changes: [{ added: [{ text: '  text: Text', before: ['interface Goal {'] }], removed: [{ text: '  text: string', before: ['interface Goal {'] }] }],
  }]);
});
