import { expect, test } from 'bun:test';
import type { Decision } from '../../../shared/board.ts';
import { DecisionUtil } from './DecisionUtil.ts';

/** An option key is typed by hand, so its case and the spaces around it do not count. */

const option = { key: 'A', label: 'A file', author: 'claude', caseFor: '', caseAgainst: '', leadsTo: '' } as const;

const decision: Decision = {
  id:                'D1', title:             'Storage', kind:              'raised', state:             'open', sourceIdeaIds:     [], whyItMatters:      '', buildsOn:          '', dependsOn:         [], facts:             [], options:           [option], position:          '',
  positionOptionKey: null, flip:              '', waitingOn:         null, answer:            null, claudeReply:       null, outcome:           null, assumptions:       [], revision:          1,
};

test('names a decision by its number and title', () => {
  expect(DecisionUtil.describe(decision)).toBe('D1 "Storage"');
});

test('finds an option by its key, and refuses one that is not there', () => {
  expect(DecisionUtil.requireOption(decision, ' a')).toEqual(option);
  expect(DecisionUtil.findOption({ ...decision, options: [{ ...option, key: 'a ' }] }, 'A')?.label).toBe('A file');
  expect(DecisionUtil.findOption(decision, 'B')).toBeUndefined();
  expect(() => DecisionUtil.requireOption(decision, 'B')).toThrow('D1 has no option B');
});
