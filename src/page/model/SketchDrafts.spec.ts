import { describe, expect, test } from 'bun:test';
import type { Action, ActionResult, Sketch } from '../../shared/board.ts';
import { ActionRefusedError } from '../api.ts';
import { SketchDrafts } from './SketchDrafts.ts';

/**
 * Typed text must never be lost and never overwrite a change by Claude. The cases that matter are the orders in which a
 * change, an answer and more typing can cross each other. The server here only replays the answers a case lists.
 */

type Answer = { revision: number } | { refused: string } | { broken: string };

function sketchAt(revision: number, source: string, acceptedEditIds: string[] = []): Sketch {
  return { id: 'loop', name: 'Loop', codeName: 'Loop', source, changes: [], revision, acceptedEditIds };
}

/** A board on which nothing but the sketch changed, unless a later board revision is given. */
function boardWith(sketch: Sketch, revision = sketch.revision) {
  return { revision, sketches: [sketch] };
}

function draftsWith(answers: Answer[], newestSketch = sketchAt(1, 'a\nb\n')) {
  const requests: Action[][] = [];
  const merges: string[] = [];
  const failures: string[] = [];
  let pause: (() => void) | null = null;
  let whileSending = () => {};

  const drafts = new SketchDrafts({
    server: {
      async send(actions): Promise<ActionResult> {
        requests.push(actions);
        const answer = answers.shift();

        if (!answer) throw new Error('No answer is listed for this request');
        whileSending();

        if ('refused' in answer) throw new ActionRefusedError(answer.refused);

        if ('broken' in answer) throw new Error(answer.broken);

        return { revision: answer.revision, summaries: [] };
      },
      readBoard: async () => boardWith(newestSketch),
    },
    whenTypingPauses(flush) {
      pause = flush;

      return () => {
        pause = null;
      };
    },
    onMerged:  (_sketchId, text) => merges.push(text),
    onFailure: (cause) => failures.push(String(cause)),
  });

  drafts.receive(boardWith(sketchAt(1, 'a\nb\n')));

  return {
    drafts,
    requests,
    merges,
    failures,
    text:          () => drafts.textOf(sketchAt(0, 'unknown')),
    editIds:       () => editIdsOf(requests.flat()),
    sendIsPlanned: () => pause !== null,
    typingPauses:  async () => {
      pause?.();
      await drafts.flushAll();
    },
    duringNextSend(action: () => void) {
      whileSending = () => {
        whileSending = () => {};

        action();
      };
    },
  };
}

const edit = (source: string, basedOn: number): Action => ({ type: 'editSketch', sketch: 'loop', source, basedOn, editId: expect.any(String) });
const replacingEdit = (source: string, basedOn: number, replaces: string[]): Action => ({ type: 'editSketch', sketch: 'loop', source, basedOn, editId: expect.any(String), replaces });
const closingEdit = (source: string, basedOn: number, follows: string[]): Action => ({ type: 'editSketch', sketch: 'loop', source, basedOn, editId: expect.any(String), follows });
const editIdsOf = (actions: Action[]) => actions.flatMap((action) => (action.type === 'editSketch' && action.editId ? [action.editId] : []));

describe('SketchDrafts', () => {
  test('sends typed text once typing pauses, with the revision it grew from', async () => {
    const { drafts, requests, typingPauses } = draftsWith([{ revision: 2 }]);
    drafts.write('loop', 'a\nb\nc');
    drafts.write('loop', 'a\nb\ncd');
    expect(requests).toEqual([]);
    await typingPauses();
    expect(requests).toEqual([[edit('a\nb\ncd', 1)]]);
  });

  test('bases the next edit on the answer, also before the board itself arrives', async () => {
    const { drafts, requests, typingPauses } = draftsWith([{ revision: 2 }, { revision: 3 }]);
    drafts.write('loop', 'a\nb\nc');
    await typingPauses();
    drafts.write('loop', 'a\nb\ncd');
    await typingPauses();
    expect(requests[1]).toEqual([edit('a\nb\ncd', 2)]);
  });

  test('takes a change over when nothing is unsent', () => {
    const { drafts, merges, text, sendIsPlanned } = draftsWith([]);
    drafts.receive(boardWith(sketchAt(2, 'a\nnew\nb\n')));
    expect(text()).toBe('a\nnew\nb\n');
    expect(merges).toEqual(['a\nnew\nb\n']);
    expect(sendIsPlanned()).toBe(false);
  });

  test('merges a change that arrives while text is unsent, and still sends that text', async () => {
    const { drafts, requests, text, typingPauses } = draftsWith([{ revision: 3 }]);
    drafts.write('loop', 'a\nb typed\n');
    drafts.receive(boardWith(sketchAt(2, 'new\na\nb\n')));
    expect(text()).toBe('new\na\nb typed\n');
    await typingPauses();
    expect(requests).toEqual([[edit('new\na\nb typed\n', 2)]]);
  });

  test('merges and sends again when the server had a newer sketch', async () => {
    const { drafts, requests, text, failures, typingPauses } = draftsWith([{ refused: 'older' }, { revision: 3 }], sketchAt(2, 'new\na\nb\n'));
    drafts.write('loop', 'a\nb typed\n');
    await typingPauses();
    expect(requests).toEqual([[edit('a\nb typed\n', 1)], [edit('new\na\nb typed\n', 2)]]);
    expect(text()).toBe('new\na\nb typed\n');
    expect(failures).toEqual([]);
  });

  test('keeps what is typed while a request is under way', async () => {
    const { drafts, text, merges, duringNextSend, sendIsPlanned } = draftsWith([{ revision: 2 }]);
    drafts.write('loop', 'a\nb typed\n');
    duringNextSend(() => {
      drafts.write('loop', 'a\nb typed on\n');
      drafts.receive(boardWith(sketchAt(2, 'a\nb typed\n')));
    });
    await drafts.flush('loop');
    expect(text()).toBe('a\nb typed on\n');
    expect(merges).toEqual([]);
    expect(sendIsPlanned()).toBe(true);
  });

  test('ignores a board older than the answer already received', async () => {
    const { drafts, text } = draftsWith([{ revision: 3 }]);
    drafts.write('loop', 'a\nb typed\n');
    await drafts.flush('loop');
    drafts.receive(boardWith(sketchAt(2, 'a\nb\n')));
    expect(text()).toBe('a\nb typed\n');
  });

  test('sends unsent text and the actions after it in one request', async () => {
    const { drafts, requests } = draftsWith([{ revision: 2 }]);
    drafts.write('loop', 'a\nb typed\n');
    await drafts.flush('loop', [{ type: 'undoSketchChange', change: 'M1' }]);
    expect(requests).toEqual([[edit('a\nb typed\n', 1), { type: 'undoSketchChange', change: 'M1' }]]);
  });

  test('takes over what an action in the same request made of the text', async () => {
    const { drafts, text } = draftsWith([{ revision: 2 }]);
    drafts.write('loop', 'a\nb typed\n');
    await drafts.flush('loop', [{ type: 'undoSketchChange', change: 'M1' }]);
    drafts.receive(boardWith(sketchAt(2, 'b typed\n')));
    expect(text()).toBe('b typed\n');
  });

  test('leaves the text alone while a word is being composed, and merges after it', () => {
    const { drafts, text, merges, sendIsPlanned } = draftsWith([]);
    drafts.setComposing('loop', true);
    drafts.write('loop', 'a\nb compo\n');
    drafts.receive(boardWith(sketchAt(2, 'new\na\nb\n')));
    expect(merges).toEqual([]);
    expect(sendIsPlanned()).toBe(false);
    drafts.setComposing('loop', false);
    expect(text()).toBe('new\na\nb compo\n');
    expect(sendIsPlanned()).toBe(true);
  });

  test('keeps the text when the connection breaks, and sends it after the next board', async () => {
    const { drafts, requests, failures, text, typingPauses, sendIsPlanned } = draftsWith([{ broken: 'offline' }, { revision: 2 }]);
    drafts.write('loop', 'a\nb typed\n');
    await typingPauses().catch(() => {});
    expect(failures).toEqual(['Error: offline']);
    expect(text()).toBe('a\nb typed\n');
    drafts.receive(boardWith(sketchAt(1, 'a\nb\n')));
    expect(sendIsPlanned()).toBe(true);
    await typingPauses();
    expect(requests).toHaveLength(2);
  });

  test('sees that an edit landed though its answer was lost, and keeps the line typed on since once', () => {
    const { drafts, text, editIds, duringNextSend } = draftsWith([{ broken: 'offline' }]);
    drafts.write('loop', 'a\nb\nnote: str\n');
    duringNextSend(() => drafts.write('loop', 'a\nb\nnote: string\n'));

    return drafts.flush('loop').catch(() => {}).then(() => {
      drafts.receive(boardWith(sketchAt(2, 'a\nb\nnote: str\n', editIds())));
      expect(text()).toBe('a\nb\nnote: string\n');
    });
  });

  test('sees that also when Claude changed the sketch right after', async () => {
    const { drafts, text, editIds } = draftsWith([{ broken: 'offline' }]);
    drafts.write('loop', 'a\nb\nnote: str\nsize: number\n');
    await drafts.flush('loop').catch(() => {});
    drafts.write('loop', 'a\nb\nnote: string\nsize: number\n');
    drafts.receive(boardWith(sketchAt(3, 'new\na\nb\nnote: str\nsize: number\n', editIds())));
    expect(text()).toBe('new\na\nb\nnote: string\nsize: number\n');
  });

  test('keeps the text of an edit that never landed, beside what Claude changed instead', async () => {
    const { drafts, text } = draftsWith([{ broken: 'offline' }]);
    drafts.write('loop', 'a\nb\nnote: string\n');
    await drafts.flush('loop').catch(() => {});
    drafts.receive(boardWith(sketchAt(2, 'new\na\nb\n')));
    expect(text()).toBe('new\na\nb\nnote: string\n');
  });

  test('keeps a typed line when Claude writes the others of an edit that never landed', async () => {
    const { drafts, text, sendIsPlanned } = draftsWith([{ broken: 'offline' }], sketchAt(1, 'a\nb\n'));
    drafts.write('loop', 'a\nb\ntitle\nauthor\nkeepFor\n');
    await drafts.flush('loop').catch(() => {});
    drafts.receive(boardWith(sketchAt(2, 'a\nb\ntitle\nauthor\n', ['of another tab'])));
    expect(text()).toBe('a\nb\ntitle\nauthor\nkeepFor\n');
    expect(sendIsPlanned()).toBe(true);
  });

  test('gives every edit an id of its own, also when it sends the same text again', async () => {
    const { drafts, editIds } = draftsWith([{ broken: 'offline' }, { revision: 2 }]);
    drafts.write('loop', 'a\nb typed\n');
    await drafts.flush('loop').catch(() => {});
    await drafts.flush('loop');
    expect(new Set(editIds()).size).toBe(2);
  });

  test('ignores a held board from before an edit that carried an action', async () => {
    const { drafts, text, merges, duringNextSend } = draftsWith([{ revision: 3 }]);
    drafts.write('loop', 'a\nb typed\n');
    duringNextSend(() => drafts.receive(boardWith(sketchAt(1, 'a\nb\n'), 2)));
    await drafts.flush('loop', [{ type: 'keepSketchChange', change: 'M1' }]);
    expect(text()).toBe('a\nb typed\n');
    expect(merges).toEqual([]);
  });

  test('ignores such a board too when it arrives after the answer', async () => {
    const { drafts, text } = draftsWith([{ revision: 3 }]);
    drafts.write('loop', 'a\nb typed\n');
    await drafts.flush('loop', [{ type: 'keepSketchChange', change: 'M1' }]);
    drafts.write('loop', 'a\nb typed on\n');
    drafts.receive(boardWith(sketchAt(1, 'a\nb\n'), 2));
    expect(text()).toBe('a\nb typed on\n');
    drafts.receive(boardWith(sketchAt(3, 'a\nb typed\n')));
    expect(text()).toBe('a\nb typed on\n');
  });

  test('passes on a refusal that no merge can help', async () => {
    const { drafts, requests } = draftsWith([{ refused: 'M1 is already kept' }]);
    drafts.write('loop', 'a\nb typed\n');
    await expect(drafts.flush('loop', [{ type: 'keepSketchChange', change: 'M1' }])).rejects.toThrow('M1 is already kept');
    expect(requests).toHaveLength(1);
  });

  test('forgets a sketch that is gone', () => {
    const { drafts, sendIsPlanned } = draftsWith([]);
    drafts.write('loop', 'typed');
    drafts.receive({ revision: 2, sketches: [] });
    expect(sendIsPlanned()).toBe(false);
    expect(drafts.unsentEdits()).toEqual([]);
  });

  describe('when the page closes', () => {
    /** What the page would send if it closed at the moment that the next request is under way. */
    async function closingDuringSend(setup: ReturnType<typeof draftsWith>, typed: string): Promise<Action[]> {
      let closing: Action[] = [];
      setup.duringNextSend(() => {
        setup.drafts.write('loop', typed);
        closing = setup.drafts.unsentEdits();
      });
      await setup.drafts.flush('loop').catch(() => {});

      return closing;
    }

    test('names the edit that is under way as the one its last words follow', async () => {
      const setup = draftsWith([{ revision: 2 }]);
      setup.drafts.write('loop', 'a\nb typed\n');
      const closing = await closingDuringSend(setup, 'a\nb typed on\n');

      expect(closing).toEqual([closingEdit('a\nb typed on\n', 1, setup.editIds())]);
    });

    test('sends the text under way again, since the closing page may cut that request off', async () => {
      const setup = draftsWith([{ revision: 2 }]);
      setup.drafts.write('loop', 'a\nb typed\n');

      expect(await closingDuringSend(setup, 'a\nb typed\n')).toHaveLength(1);
    });

    test('sends the old text when the words under way were deleted again', async () => {
      const setup = draftsWith([{ revision: 2 }]);
      setup.drafts.write('loop', 'a\nb typed\n');

      expect(await closingDuringSend(setup, 'a\nb\n')).toEqual([closingEdit('a\nb\n', 1, setup.editIds())]);
    });

    test('names every edit that may have landed on the same revision', async () => {
      const setup = draftsWith([{ broken: 'offline' }, { revision: 2 }]);
      setup.drafts.write('loop', 'a\nb typed\n');
      await setup.drafts.flush('loop').catch(() => {});
      const closing = await closingDuringSend(setup, 'a\nb typed on\n');

      expect(setup.editIds()).toHaveLength(2);
      expect(closing).toEqual([closingEdit('a\nb typed on\n', 1, setup.editIds())]);
    });

    test('names an edit that was answered together with an action, until the board tells what that made of it', async () => {
      const setup = draftsWith([{ revision: 2 }]);
      setup.drafts.write('loop', 'a\nb typed\n');
      await setup.drafts.flush('loop', [{ type: 'keepSketchChange', change: 'M1' }]);
      expect(setup.drafts.unsentEdits()).toEqual([]);
      setup.drafts.write('loop', 'a\nb typed on\n');
      const closing = setup.drafts.unsentEdits();
      expect(closing).toEqual([closingEdit('a\nb typed on\n', 1, setup.editIds())]);
      setup.drafts.receive(boardWith(sketchAt(2, 'a\nb typed\n', setup.editIds())));

      expect(setup.drafts.unsentEdits()).toEqual([closingEdit('a\nb typed on\n', 2, editIdsOf(closing))]);
    });

    test('follows nothing once every edit was answered, and sends nothing without unsent words', async () => {
      const { drafts } = draftsWith([{ revision: 2 }]);
      drafts.write('loop', 'a\nb typed\n');
      await drafts.flush('loop');
      expect(drafts.unsentEdits()).toEqual([]);
      drafts.write('loop', 'a\nb typed on\n');

      expect(drafts.unsentEdits()).toEqual([closingEdit('a\nb typed on\n', 2, [])]);
    });
  });

  describe('when the page comes back after it closed', () => {
    /** An empty sketch that got one line, in a page that closed and came back. */
    function backWithOneLine(answers: Answer[], newestSketch?: Sketch) {
      const setup = draftsWith(answers, newestSketch);
      setup.drafts.receive(boardWith(sketchAt(2, '')));
      setup.drafts.write('loop', 'type A = 1');

      return { ...setup, closingIds: editIdsOf(setup.drafts.unsentEdits()) };
    }

    test('holds each line once when the closing edit landed', () => {
      const { drafts, text, closingIds } = backWithOneLine([]);
      drafts.write('loop', 'type A = 1\ntype B = 2');
      drafts.receive(boardWith(sketchAt(3, 'type A = 1', closingIds)));

      expect(text()).toBe('type A = 1\ntype B = 2');
    });

    test('keeps the text when the closing edit did not land, and sends it again in the place of that edit', async () => {
      const { drafts, requests, text, typingPauses, closingIds } = backWithOneLine([{ revision: 4 }]);
      drafts.write('loop', 'type A = 1\ntype B = 2');
      drafts.receive(boardWith(sketchAt(3, 'type C = 3')));
      expect(text()).toBe('type A = 1\ntype B = 2\n\ntype C = 3');
      await typingPauses();

      expect(closingIds).toHaveLength(1);
      expect(requests).toEqual([[replacingEdit('type A = 1\ntype B = 2\n\ntype C = 3', 3, closingIds)]]);
    });

    test('names the first closing edit when it closes again', () => {
      const { drafts, closingIds } = backWithOneLine([]);
      drafts.write('loop', 'type A = 1\ntype B = 2');

      expect(closingIds).toHaveLength(1);
      expect(drafts.unsentEdits()).toEqual([closingEdit('type A = 1\ntype B = 2', 2, closingIds)]);
    });

    test('still knows the closing edit when the edit before it is answered later', async () => {
      const { drafts, text, duringNextSend } = draftsWith([{ revision: 2 }]);
      let closingIds: string[] = [];
      drafts.write('loop', 'a\nb\nnote: s\n');
      duringNextSend(() => {
        drafts.write('loop', 'a\nb\nnote: s\ntype A = 1\n');
        closingIds = editIdsOf(drafts.unsentEdits());
      });
      await drafts.flush('loop');
      drafts.write('loop', 'a\nb\nnote: s\ntype A = 12\n');
      drafts.receive(boardWith(sketchAt(3, 'a\nb\nnote: s\ntype A = 1\n', closingIds)));

      expect(text()).toBe('a\nb\nnote: s\ntype A = 12\n');
    });

    test('still knows the closing edit when a board from before it arrives first', () => {
      const { drafts, text, closingIds } = backWithOneLine([]);
      drafts.receive(boardWith(sketchAt(3, 'type C = 3')));
      drafts.write('loop', 'type A = 12\n\ntype C = 3');
      drafts.receive(boardWith(sketchAt(4, 'type C = 3\n\ntype A = 1', closingIds)));

      expect(text()).toBe('type A = 12\n\ntype C = 3');
    });

    test('holds a line of Claude once that came in between the lines that the closing edit deleted', () => {
      const { drafts, text } = draftsWith([]);
      drafts.receive(boardWith(sketchAt(2, 'type A = 1\ntype B = 2')));
      drafts.write('loop', 'type D = 4');
      const closingIds = editIdsOf(drafts.unsentEdits());
      drafts.receive(boardWith(sketchAt(3, 'type A = 1\ntype C = 3\ntype B = 2')));
      expect(text()).toBe('type D = 4\ntype C = 3');
      drafts.receive(boardWith(sketchAt(4, 'type C = 3\ntype E = 5\ntype D = 4', closingIds)));

      expect(text()).toBe('type C = 3\ntype E = 5\ntype D = 4');
    });

    test('forgets the closing edit once a later edit is answered', async () => {
      const { drafts, typingPauses } = backWithOneLine([{ revision: 3 }]);
      drafts.write('loop', 'type A = 1\ntype B = 2');
      await typingPauses();

      expect(drafts.unsentEdits()).toEqual([]);
    });
  });
});
