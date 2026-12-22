import { expect, test } from 'bun:test';
import { EntityUtil } from './EntityUtil.ts';

/** An id made by hand may hold a colon, which also separates the kind from the id in a key. */

test('a key gives back the kind and the id, also when the id holds a colon', () => {
  expect(EntityUtil.kindAndIdOf(EntityUtil.keyOf('idea', 'outcomes'))).toEqual(['idea', 'outcomes']);
  expect(EntityUtil.kindAndIdOf(EntityUtil.keyOf('link', 'a:b'))).toEqual(['link', 'a:b']);
});
