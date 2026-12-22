import { expect, test } from 'bun:test';
import { LabelUtil } from './LabelUtil.ts';

/** Requests are written by hand, so case and spaces around a label do not count; an id has to be exact. */

const items = [{ id: 'first', label: 'Second' }, { id: 'second', label: 'Run outcomes' }];

test('labels are the same without regard to case and outer spaces', () => {
  expect(LabelUtil.isSameLabel(' Run Outcomes', 'run outcomes ')).toBe(true);
  expect(LabelUtil.isSameLabel('Run outcomes', 'Runoutcomes')).toBe(false);
});

test('an id is found before a label', () => {
  expect(LabelUtil.findByReference(items, 'second')?.id).toBe('second');
  expect(LabelUtil.findByReference(items, 'Second')?.id).toBe('first');
  expect(LabelUtil.findByReference(items, 'RUN OUTCOMES ')?.id).toBe('second');
  expect(LabelUtil.findByReference(items, 'third')).toBeUndefined();
});
