import { describe, expect, test } from 'bun:test';
import { placeChanges } from './RecentChanges.ts';
import { exampleBoard, exampleIdea } from './testing/ExampleBoard.ts';

/** Marking follows from where an idea came from and went; a change that moves nothing must not light up the graph. */

describe('placeChanges', () => {
  test('names new and moved ideas, and no others', () => {
    const previous = exampleBoard({ ideas: [exampleIdea('stays'), exampleIdea('moves'), exampleIdea('leaves')] });
    const next = exampleBoard({ ideas: [exampleIdea('stays', { label: 'Renamed', pinned: true }), exampleIdea('moves', { place: 'parked' }), exampleIdea('arrives', { place: 'arrived' })] });

    expect(placeChanges(previous, next)).toEqual([{ ideaId: 'moves', from: 'board', to: 'parked' }, { ideaId: 'arrives', from: null, to: 'arrived' }]);
  });
});
