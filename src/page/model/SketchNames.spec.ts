import { describe, expect, test } from 'bun:test';
import type { Sketch } from '../../shared/board.ts';
import { ActionRefusedError } from '../api.ts';
import { SketchNames } from './SketchNames.ts';

/**
 * The board tells the old name until a rename lands. The cases that matter are a board that comes in between, a rename
 * that never arrived and one the server turned down.
 */

type Answer = { revision: number } | { refused: string } | { broken: string };

function sketchNamed(name: string): Sketch {
  return { id: 'loop', name, codeName: name, source: '', changes: [], revision: 1, acceptedEditIds: [] };
}

const boardAt = (revision: number, name: string) => ({ revision, sketches: [sketchNamed(name)] });

function namesWith(answers: Answer[]) {
  const requests: string[] = [];
  const failures: string[] = [];

  const names = new SketchNames({
    async rename(_sketchId, name) {
      requests.push(name);
      const answer = answers.shift();

      if (!answer) throw new Error('No answer is listed for this request');

      if ('refused' in answer) throw new ActionRefusedError(answer.refused);

      if ('broken' in answer) throw new Error(answer.broken);

      return { revision: answer.revision, summaries: [] };
    },
    onFailure: (cause) => failures.push(String(cause)),
  });

  return { names, requests, failures };
}

describe('SketchNames', () => {
  test('keeps the given name until a board that holds it', async () => {
    const { names } = namesWith([{ revision: 5 }]);
    names.rename('loop', 'New');
    await names.areSent();
    names.receive(boardAt(4, 'Old'));
    expect(names.nameOf(sketchNamed('Old'))).toBe('New');
    names.receive(boardAt(6, 'By Claude'));
    expect(names.nameOf(sketchNamed('By Claude'))).toBe('By Claude');
  });

  test('keeps a name that could not be sent, and sends it with the next board', async () => {
    const { names, requests, failures } = namesWith([{ broken: 'offline' }, { revision: 3 }]);
    names.rename('loop', 'New');
    await names.areSent();
    expect(failures).toEqual(['Error: offline']);
    expect(names.nameOf(sketchNamed('Old'))).toBe('New');
    expect(names.unsentRenames()).toEqual([{ type: 'renameSketch', sketch: 'loop', name: 'New' }]);
    names.receive(boardAt(2, 'Old'));
    await names.areSent();
    expect(requests).toEqual(['New', 'New']);
    expect(names.unsentRenames()).toEqual([]);
  });

  test('sends the old name too when User goes back to it while the new one is under way', async () => {
    const { names, requests } = namesWith([{ revision: 2 }, { revision: 3 }]);
    names.rename('loop', 'New');
    await Promise.resolve();
    expect(requests).toEqual(['New']);
    names.rename('loop', 'Old');
    names.receive(boardAt(1, 'Old'));
    await names.areSent();
    expect(requests).toEqual(['New', 'Old']);
    names.receive(boardAt(2, 'New'));
    expect(names.nameOf(sketchNamed('New'))).toBe('Old');
  });

  test('does not take an older board for the answer to a name that was lost', async () => {
    const { names, requests } = namesWith([{ broken: 'lost' }, { broken: 'offline' }, { revision: 3 }]);
    names.rename('loop', 'New');
    await names.areSent();
    names.rename('loop', 'Old');
    await names.areSent();
    names.receive(boardAt(1, 'Old'));
    await names.areSent();
    expect(requests).toEqual(['New', 'Old', 'Old']);
  });

  test('falls back to the name on the board when the server refuses the new one', async () => {
    const { names, failures } = namesWith([{ refused: 'taken' }]);
    names.rename('loop', 'New');
    await names.areSent();
    expect(names.nameOf(sketchNamed('Old'))).toBe('Old');
    expect(failures).toHaveLength(1);
  });

  test('sends only the last of two names given in a row', async () => {
    const { names, requests } = namesWith([{ revision: 2 }]);
    names.rename('loop', 'First');
    names.rename('loop', 'Second');
    await names.areSent();
    expect(requests).toEqual(['Second']);
  });

  test('forgets the name of a sketch that is gone', async () => {
    const { names } = namesWith([{ broken: 'offline' }]);
    names.rename('loop', 'New');
    await names.areSent();
    names.receive({ revision: 2, sketches: [] });
    expect(names.unsentRenames()).toEqual([]);
  });
});
