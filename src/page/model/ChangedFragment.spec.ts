import { describe, expect, test } from 'bun:test';
import { changedLines } from '../../lib/source-lines/SourceLinesInterface.ts';
import { changedFragment } from './ChangedFragment.ts';

/** Lines that changed in several places of one model must be read together, or a field loses the model or the object it is in. */

describe('changedFragment', () => {
  test('puts the changes of one model back among its unchanged lines', () => {
    const { added } = changedLines('interface Run {\n  id: string\n  name: string\n}', 'interface Run {\n  source: {\n  id: string\n  }\n  name: string\n  last: number\n}');
    const { lines, changedLines: changedIndexes } = changedFragment(added);

    expect(lines).toEqual(['interface Run {', '  source: {', '  id: string', '  }', '  name: string', '  last: number']);
    expect([...changedIndexes]).toEqual([1, 3, 5]);
  });

  test('starts anew for a model whose lines are not there yet', () => {
    const { parsed } = changedFragment([
      { text: '  minutes: number', before: ['interface Run {', '  id: string'] },
      { text: '  name: string', before: ['interface Stage {'] },
    ]);

    expect(parsed.fields.map(({ modelName, line }) => [modelName, line])).toEqual([['Run', 1], ['Run', 2], ['Stage', 4]]);
  });

  test('is empty without changed lines', () => {
    expect(changedFragment([])).toMatchObject({ lines: [], parsed: { models: [] } });
  });
});
