import { expect, test } from 'bun:test';
import { sketchCodeName } from './SketchCodeName.ts';

/** The code name must read as one word of code whatever the sketch is called; empty tells the caller to refuse the name. */

test.each([
  ['Learning loop', 'LearningLoop'],
  ['  lessons as a log! ', 'LessonsAsALog'],
  ['2nd try', 'Sketch2ndTry'],
  ['één café', 'ÉénCafé'],
  ['?!', ''],
  ['', ''],
])('calls %j %j', (name, codeName) => {
  expect(sketchCodeName(name)).toBe(codeName);
});
