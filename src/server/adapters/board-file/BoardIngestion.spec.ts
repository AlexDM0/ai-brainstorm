import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ScratchBoard } from '../../testing/ScratchBoard.ts';
import type { JsonValue } from '../@types/FieldCheckTypes.ts';
import { BoardFileError } from './BoardFileError.ts';
import { BoardIngestion } from './BoardIngestion.ts';

/**
 * A board file is User's only copy of a session. An older or partial one has to open, whatever a server wrote has to open
 * again, and one that cannot be used has to stay as it is, with the field named.
 */

let scratch: ScratchBoard;

beforeEach(() => {
  scratch = new ScratchBoard();
});

afterEach(() => scratch.remove());

const read = () => new BoardIngestion(scratch.file).read();

/** Writes a board with these fields; `undefined` leaves a field out. */
function write(fields: Record<string, JsonValue | undefined>): string {
  const text = JSON.stringify({ revision: 12, topic: 'Example topic', ...fields });
  scratch.writeFile(text);

  return text;
}

test('no file gives no board, and nothing is written', () => {
  expect(new BoardIngestion(join(scratch.folder, 'missing.json')).read()).toBeNull();
});

describe('an older board', () => {
  test('from before the Model step opens with the step not started, and with all it held', () => {
    write({
      phase:                 'decide',
      decisionsStarted:      true,
      decisionListRequested: false,
      focusDecisionId:       'D1',
      ideas:                 [{ id: 'outcomes', label: 'Outcomes', author: 'owner', place: 'board', pinned: true, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 3 }],
      history:               [{ revision: 12, actor: 'claude', summary: 'added "Outcomes" (owner)' }],
      plan:                  { markdown: '# Plan', updatedNote: null, revision: 11 },
    });

    expect(read()).toEqual({
      revision:              12,
      topic:                 'Example topic',
      phase:                 'decide',
      decisionsStarted:      true,
      decisionListRequested: false,
      focusDecisionId:       'D1',
      ideas:                 [{ id: 'outcomes', label: 'Outcomes', author: 'owner', place: 'board', pinned: true, clusterId: null, proposedCutReason: null, cutObjection: null, previousLabel: null, revision: 3 }],
      links:                 [],
      clusters:              [],
      decisions:             [],
      decisionCount:         0,
      modelStarted:          false,
      sketches:              [],
      sketchChangeCount:     0,
      plan:                  { markdown: '# Plan', updatedNote: null, revision: 11 },
      planCommentCount:      0,
      ending:                null,
      research:              [],
      history:               [{ revision: 12, actor: 'claude', summary: 'added "Outcomes" (owner)' }],
      removals:              [],
    });
  });

  test('with the former Settled list has its ideas back on the graph', () => {
    write({ ideas: [{ id: 'outcomes', label: 'Outcomes', place: 'settled' }] });

    expect(read()?.ideas).toMatchObject([{ place: 'board' }]);
  });

  test('from before edit ids has sketches that accepted none', () => {
    write({ modelStarted: true, sketches: [{ id: 'goals', name: 'Goals', codeName: 'Goals', source: '', changes: [], revision: 4 }] });

    expect(read()?.sketches).toEqual([{ id: 'goals', name: 'Goals', codeName: 'Goals', source: '', changes: [], revision: 4, acceptedEditIds: [] }]);
  });

  test('with records that say no more than what they are opens with every field that the board needs', () => {
    write({
      ideas:     [{ id: 'outcomes', label: 'Outcomes' }],
      clusters:  [{ id: 'cluster-measuring', label: 'Measuring' }],
      decisions: [{ id: 'D1', title: 'Storage', options: [{ key: 'A', label: 'A file' }], facts: [{ text: 'Files are small' }], assumptions: [{ text: 'One user' }] }],
      research:  [{ id: 'R1', question: 'What is usual?', review: { state: 'running' } }],
      sketches:  [{ id: 'goals', name: 'Goals', codeName: 'Goals', source: '', changes: [{ id: 'M1', state: 'waiting' }] }],
      plan:      { markdown: '# Plan', comments: [{ id: 'C1', text: 'Shorter' }] },
    });

    expect(read()).toMatchObject({
      ideas:     [{ author: 'claude', place: 'board', pinned: false, clusterId: null, revision: 0 }],
      clusters:  [{ folded: false, revision: 0 }],
      decisions: [{
        kind:          'raised',
        state:         'open',
        sourceIdeaIds: [],
        dependsOn:     [],
        options:       [{ author: 'claude', caseFor: '', caseAgainst: '', leadsTo: '' }],
        facts:         [{ source: '', verified: false }],
        assumptions:   [{ reason: '', confirmed: false, pulledOut: false }],
        answer:        null,
      }],
      research: [{ state: 'done', askedBy: 'claude', sources: [], ideaIds: [], decisionIds: [], review: { verdict: null, notes: '' } }],
      sketches: [{ changes: [{ said: null, about: null, result: null, added: [], removed: [] }], acceptedEditIds: [] }],
      plan:     { updatedNote: null, comments: [{ blockIndex: 0, excerpt: '', revision: 0 }] },
    });
  });
});

describe('a file with more than the board knows', () => {
  test('opens and keeps the extra fields, at every level', () => {
    write({ mood: 'calm', ideas: [{ id: 'outcomes', label: 'Outcomes', colour: 'blue' }], plan: { markdown: '# Plan', draft: 2 } });

    expect(read()).toMatchObject(JSON.parse('{"mood":"calm","ideas":[{"colour":"blue"}],"plan":{"draft":2}}'));
  });

  test('opens with the values that an earlier version took from the API without a check', () => {
    write(JSON.parse(`{
      "ideas":     [{ "id": "outcomes", "label": "Outcomes", "author": "someone" }],
      "decisions": [
        { "id": "D1", "title": "Storage", "state": "undecided", "kind": "vague", "dependsOn": "D9", "options": [{ "key": "A", "label": "A file", "author": "someone", "caseFor": 1, "caseAgainst": ["Slow"], "leadsTo": true }],
          "facts": [{ "text": "Files are small", "source": 7, "verified": false }] },
        { "id": "D2", "title": "Format", "dependsOn": null, "assumptions": [{ "text": "One user", "reason": 3 }] }
      ],
      "plan":      { "markdown": "# Plan", "updatedNote": 5, "comments": [{ "id": "C1", "blockIndex": null, "excerpt": "Plan", "text": "Shorter" }] }
    }`));

    expect(read()).toMatchObject(JSON.parse(`{
      "ideas":     [{ "author": "someone" }],
      "decisions": [{ "state": "undecided", "kind": "vague", "dependsOn": ["D9"], "options": [{ "caseFor": 1 }], "facts": [{ "source": 7 }] }, { "dependsOn": [] }],
      "plan":      { "updatedNote": 5, "comments": [{ "blockIndex": 0 }] }
    }`));
  });
});

describe('a board from before the numbers were counted', () => {
  const countsOf = (fields: Record<string, JsonValue>) => {
    write(fields);
    const board = read();

    return { decisionCount: board?.decisionCount, planCommentCount: board?.planCommentCount };
  };

  test('counts on from the highest number on the board', () => {
    expect(countsOf({
      decisions: [{ id: 'D2', title: 'Storage' }, { id: 'A', title: 'Working assumptions' }],
      plan:      { markdown: '# Plan', comments: [{ id: 'C3', text: 'Shorter' }] },
    })).toEqual({ decisionCount: 2, planCommentCount: 3 });
    expect(countsOf({})).toEqual({ decisionCount: 0, planCommentCount: 0 });
  });

  test('counts on from numbers that only the removals and the history still tell about', () => {
    expect(countsOf({ removals: [{ kind: 'decision', id: 'D7', revision: 3 }], history: [{ summary: 'resolved plan comment C6' }] })).toEqual({ decisionCount: 7, planCommentCount: 6 });
  });

  test('keeps a count that is ahead of every number still found', () => {
    expect(countsOf({ decisionCount: 9, planCommentCount: 8, decisions: [{ id: 'D2', title: 'Storage' }] })).toEqual({ decisionCount: 9, planCommentCount: 8 });
  });
});

describe('a file that cannot be used', () => {
  function refusalOf(text: string): BoardFileError {
    try {
      scratch.reopen();
    } catch (error) {
      expect(scratch.readFile()).toBe(text);

      if (error instanceof BoardFileError) return error;

      throw error;
    }

    throw new Error('The board opened');
  }

  test('is refused by the name of the file and the field, and stays as it is', () => {
    const cases: [Record<string, JsonValue | undefined>, string][] = [
      [{ revision: undefined }, '"revision" must be a whole number from 0'],
      [{ revision: '12' }, '"revision" must be a whole number from 0'],
      [{ topic: undefined }, '"topic" must be a text'],
      [{ phase: 'dream' }, '"phase" must be one of "explore", "model", "decide", "plan"'],
      [{ history: null }, '"history" must be a list'],
      [{ ideas: {} }, '"ideas" must be a list'],
      [{ ideas: [{ id: 'outcomes', label: 'Outcomes' }, 'Baseline'] }, '"ideas[1]" must be an object'],
      [{ ideas: [{ id: 'outcomes', label: 'Outcomes' }, { id: 'baseline' }] }, '"ideas[1].label" must be a text'],
      [{ ideas: [{ id: 'outcomes', label: 'Outcomes', place: 'elsewhere' }] }, '"ideas[0].place" must be one of'],
      [{ links: [{ id: 'link', kind: 'likes', from: 'a', to: 'b' }] }, '"links[0].kind" must be one of'],
      [{ clusters: [{ id: 'cluster', label: 'Measuring', folded: 'no' }] }, '"clusters[0].folded" must be true or false'],
      [{ decisions: [{ id: 'D1', title: 'Storage', options: [{ key: 'A' }] }] }, '"decisions[0].options[0].label" must be a text'],
      [{ sketches: [{ id: 'goals', name: 'Goals', codeName: 'Goals' }] }, '"sketches[0].source" must be a text'],
      [{ plan: { markdown: 5 } }, '"plan.markdown" must be a text'],
      [{ plan: { markdown: '# Plan', comments: [{ id: 'C1', text: 'Shorter', blockIndex: 'first' }] } }, '"plan.comments[0].blockIndex" must be a number'],
      [{ research: [{ id: 'R1', question: 'What?', sources: [{ title: 'Example' }] }] }, '"research[0].sources[0].url" must be a text'],
    ];

    for (const [fields, sentence] of cases) {
      const text = write(fields);
      const { message } = refusalOf(text);

      expect(message).toStartWith(`The board file ${scratch.file} cannot be used: ${sentence}`);
      expect(message).toEndWith('The file was not changed; repair it, or start with another file.');
    }
  });

  test('is refused when it is empty, cut off or no board at all', () => {
    for (const text of ['', '{"revision": 3, "topic": "Exam']) {
      scratch.writeFile(text);
      expect(refusalOf(text).refusal.reason).toBe('notJson');
    }

    for (const text of ['null', '[]', '"board"', '12']) {
      scratch.writeFile(text);
      expect(refusalOf(text).message).toStartWith(`The board file ${scratch.file} does not hold a board.`);
    }
  });

  test('is refused when it cannot be read, and not taken for a missing one', () => {
    const folder = join(scratch.folder, 'folder.json');
    mkdirSync(folder);

    expect(() => new BoardIngestion(folder).read()).toThrow(`The board file ${folder} cannot be read`);
  });
});
