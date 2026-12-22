import { describe, expect, test } from 'bun:test';
import { modelBlocks } from './ModelBlocks.ts';
import { pairedModels } from './PairedModels.ts';

/** Which model is which: the name decides, and a new name only when nothing else can explain it. */

function pairsBetween(before: string[], after: string[]): string[] {
  const [beforeLines, afterLines] = [before, after].map((models) => models.join('\n').split('\n'));

  if (!beforeLines || !afterLines) return [];

  return pairedModels(beforeLines, afterLines, modelBlocks(beforeLines), modelBlocks(afterLines)).map(([old, current]) => `${old.name}${old.start}-${current.name}${current.start}`);
}

function model(name: string, ...fields: string[]): string {
  return [`interface ${name} {`, ...fields, '}'].join('\n');
}

describe('pairedModels', () => {
  test('pairs by name, also when another model resembles it more', () => {
    expect(pairsBetween([model('Run', 'id', 'text')], [model('Note', 'id', 'text'), model('Run', 'key')])).toEqual(['Run0-Run4']);
  });

  test('pairs a renamed model that kept most of its fields', () => {
    expect(pairsBetween([model('Run', 'id', 'text')], [model('Attempt', 'id', 'text', 'at')])).toEqual(['Run0-Attempt0']);
  });

  test('takes one shared field for no proof of a new name', () => {
    expect(pairsBetween([model('Run', 'id')], [model('Note', 'id', 'text')])).toEqual([]);
  });

  test('pairs a small model that is the same but for its name, also where it names itself', () => {
    expect(pairsBetween([model('Run', 'id')], [model('Attempt', 'id')])).toEqual(['Run0-Attempt0']);
    expect(pairsBetween([model('Run', 'next: Run')], [model('Attempt', 'next: Attempt')])).toEqual(['Run0-Attempt0']);
    expect(pairsBetween([model('Run')], [model('Attempt')])).toEqual(['Run0-Attempt0']);
  });

  test('pairs no small model when two could be the renamed one', () => {
    expect(pairsBetween([model('Run', 'id')], [model('Attempt', 'id'), model('Note', 'id')])).toEqual([]);
    expect(pairsBetween([model('Run', 'id'), model('Stage', 'id')], [model('Attempt', 'id')])).toEqual([]);
  });

  test('leaves the larger model in place when two changed places', () => {
    expect(pairsBetween([model('A', 'id'), model('B', 'id', 'text')], [model('B', 'id', 'text'), model('A', 'id')])).toEqual(['B3-B0']);
  });

  test('pairs a repeated name with the one it shares the most lines with', () => {
    expect(pairsBetween([model('A', 'id', 'text')], [model('A', 'key'), model('A', 'id', 'text')])).toEqual(['A0-A3']);
  });
});
