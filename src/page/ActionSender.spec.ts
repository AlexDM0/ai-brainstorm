import { type Mock, afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { ActionSender, undoOutcome } from './ActionSender.ts';

/** An undo can take back less than User expects, and then the toast is the only place that says so. Its button undoes no other action than its own. */

describe('ActionSender', () => {
  let fetching: Mock<typeof fetch>;

  beforeEach(() => {
    fetching = spyOn(globalThis, 'fetch');
  });

  afterEach(() => fetching.mockRestore());

  /** Sends one action, and gives the Undo of its message together with what the page says after it. */
  async function sendWithMessage() {
    const { promise: undo, resolve: takeUndo } = Promise.withResolvers<(() => void) | undefined>();
    const { promise: said, resolve: say } = Promise.withResolvers<string>();
    let messageCount = 0;

    const show = (message: string, onUndo?: () => void) => {
      messageCount += 1;

      if (messageCount === 1) takeUndo(onUndo);
      else say(message);
    };

    fetching.mockResolvedValueOnce(Response.json({ revision: 7, summaries: [] }));
    const sender = new ActionSender({ show, showFailure: (message) => say(`Failure: ${message}`) }, () => {});
    sender.act([{ type: 'answerDecision', decision: 'D1', text: 'Yes' }], 'D1: sent to Claude');

    return { sender, undo: await undo, said };
  }

  const lastRequest = () => ({ path: fetching.mock.lastCall?.[0], body: JSON.parse(String(fetching.mock.lastCall?.[1]?.body)) });

  test('the Undo of a message names the revision of its action', async () => {
    const { undo, said } = await sendWithMessage();
    fetching.mockResolvedValueOnce(Response.json({ revision: 8, summaries: [], undone: true, keptIn: [] }));
    undo?.();

    expect(await said).toBe('Undone');
    expect(lastRequest()).toEqual({ path: '/api/undo', body: { revision: 7 } });
  });

  test('a refused undo gives the reason of the server', async () => {
    const { undo, said } = await sendWithMessage();
    fetching.mockResolvedValueOnce(Response.json({ error: 'This is not your last change any more' }, { status: 400 }));
    undo?.();

    expect(await said).toBe('Failure: This is not your last change any more');
  });

  test('the key takes back the last change, whichever that is', async () => {
    const { sender, said } = await sendWithMessage();
    fetching.mockResolvedValueOnce(Response.json({ revision: 8, summaries: [], undone: true, keptIn: ['D1'] }));
    sender.undo();

    expect(await said).toBe('Undone, except what changed since in D1');
    expect(lastRequest()).toEqual({ path: '/api/undo', body: {} });
  });

  test('tells its caller whether the server took the actions, so that a refused or lost text can stay', async () => {
    const sender = new ActionSender({ show: () => {}, showFailure: () => {} }, () => {});
    const answer = () => sender.act([{ type: 'answerDecision', decision: 'D1', text: 'Yes' }]);

    fetching.mockResolvedValueOnce(Response.json({ revision: 7, summaries: [] }));

    expect(await answer()).toBe(true);
    fetching.mockResolvedValueOnce(Response.json({ error: 'No decision D1' }, { status: 400 }));

    expect(await answer()).toBe(false);
    fetching.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    expect(await answer()).toBe(false);
  });
});

describe('undoOutcome', () => {
  test('is short when everything was taken back', () => {
    expect(undoOutcome({ undone: true, keptIn: [], summaries: ['undid: pinned "Cost"'] })).toBe('Undone');
  });

  test('names the sketches where something stayed', () => {
    expect(undoOutcome({ undone: true, keptIn: ['Loop', 'Report'], summaries: [] })).toBe('Undone, except what changed since in Loop, Report');
  });

  test('gives the reason as a sentence when nothing was', () => {
    expect(undoOutcome({ undone: false, keptIn: ['Loop'], summaries: ['could not undo, because "Loop" changed since'] })).toBe('Could not undo, because "Loop" changed since');
  });
});
