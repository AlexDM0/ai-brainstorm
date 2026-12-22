import { describe, expect, test } from 'bun:test';
import { type NamedSource, parseSketch, parseSketches } from '../../lib/model-language/ModelLanguageInterface.ts';
import { layoutMap, type MapCard, type MapGuest, type MapLayout } from './MapLayout.ts';

/** Whatever refers to what, every model gets one card, no two cards overlap, and every reference gets a line within the map. */

const NAMES = ['A', 'B', 'C', 'D', 'E'];
const EVERY_LINK_SET = 2 ** 10;

function overlaps(first: MapCard, second: MapCard): boolean {
  return first.left < second.left + second.width && second.left < first.left + first.width && first.top < second.top + second.height && second.top < first.top + first.height;
}

function expectSoundLayout({ cards, paths, width, height }: MapLayout): void {
  for (const [index, card] of cards.entries()) {
    expect(cards.slice(index + 1).filter((other) => overlaps(card, other))).toEqual([]);
    expect(card.left).toBeGreaterThanOrEqual(0);
    expect(card.top).toBeGreaterThanOrEqual(0);
    expect(card.left + card.width).toBeLessThanOrEqual(width);
    expect(card.top + card.height).toBeLessThanOrEqual(height);
  }

  expect(new Set(cards.map(({ key }) => key)).size).toBe(cards.length);
  expect(paths.filter((path) => /NaN|undefined|Infinity/.test(path))).toEqual([]);
}

/** Each bit of `linkSet` is one reference between two of the models, self references and cycles included. */
function sourceWithLinks(linkSet: number): string {
  return NAMES.map((name, index) => {
    const targets = NAMES.filter((_, target) => linkSet & (1 << ((index * 3 + target * 2) % 10)));

    return `interface ${name} {\n${targets.map((target) => `  to${target}: ${target}\n`).join('')}}`;
  }).join('\n\n');
}

describe('layoutMap', () => {
  test('gives an empty sketch an empty map', () => {
    expect(layoutMap(parseSketch(''), [])).toEqual({ cards: [], paths: [], width: 0, height: 0 });
  });

  test('puts a model to the right of what refers to it', () => {
    const { cards, paths } = layoutMap(parseSketch('interface Lesson {}\ninterface Run { used: Lesson }'), []);

    expect(cards.map(({ name, column, firstLine }) => [name, column, firstLine])).toEqual([['Lesson', 1, 0], ['Run', 0, 1]]);
    expect(paths).toHaveLength(1);
  });

  test('draws one line for a field that names a model twice', () => {
    expect(layoutMap(parseSketch('interface Run { used: Run | Run[] }'), []).paths).toHaveLength(1);
  });

  test('keeps cards apart for cycles and self references of any shape', () => {
    for (let linkSet = 0; linkSet < EVERY_LINK_SET; linkSet++) {
      const guests: MapGuest[] = linkSet % 3 ? [] : [
        { sketchId: 'log', sketchName: 'Log', name: 'Entry', target: 'C' },
        { sketchId: 'log', sketchName: 'Log', name: 'Entry', target: 'A' },
      ];

      expectSoundLayout(layoutMap(parseSketch(sourceWithLinks(linkSet)), guests));
    }
  });

  test('shows a model of another sketch once, apart from a model here with the same name', () => {
    const sketches: NamedSource[] = [
      { id: 'here', name: 'Here', codeName: 'Here', source: 'interface Run { a: Log.Lesson; own: Lesson }\ninterface Lesson { b: Log.Lesson }' },
      { id: 'log', name: 'Log', codeName: 'Log', source: 'interface Lesson {}' },
    ];

    const layout = layoutMap(parseSketches(sketches).get('here') ?? parseSketch(''), []);

    expectSoundLayout(layout);
    expect(layout.cards.map(({ key, guest }) => [key, guest?.name ?? null])).toEqual([['Run', null], ['Lesson', null], ['log.Lesson', 'Log']]);
    expect(layout.paths).toHaveLength(3);
  });

  test('gives a guest that is used here and refers back one card', () => {
    const elsewhere = [{ id: 'log', name: 'Log', codeName: 'Log', modelNames: ['Entry'] }];
    const layout = layoutMap(parseSketch('interface Run {\n  last: Log.Entry\n}', elsewhere), [{ sketchId: 'log', sketchName: 'Log', name: 'Entry', target: 'Run' }]);

    expect(layout.cards.map(({ key }) => key)).toEqual(['Run', 'log.Entry']);
    expect(layout.paths).toHaveLength(2);
  });

  test('puts a guest that refers to a model here in the column before it', () => {
    const guest = { sketchId: 'log', sketchName: 'Log', name: 'Entry' };
    const layout = layoutMap(parseSketch('interface Run { used: Lesson }\ninterface Lesson {}'), [{ ...guest, target: 'Lesson' }, { ...guest, target: 'Lesson' }, { ...guest, target: 'Gone' }]);

    expectSoundLayout(layout);
    expect(layout.cards.filter(({ guest: home }) => home).map(({ name, column }) => [name, column])).toEqual([['Entry', 0]]);
    expect(layout.paths).toHaveLength(2);
  });

  test('gives a model that is there twice two cards', () => {
    const layout = layoutMap(parseSketch('interface Run {}\ninterface Run { again: Run }'), []);

    expectSoundLayout(layout);
    expect(layout.cards).toHaveLength(2);
  });

  test('gives models that share a line a card with their own part of it', () => {
    const layout = layoutMap(parseSketch('  interface Run { used: Lesson } interface Lesson { by: Stage } // both\ninterface Stage {\n  a: string\n} type Id = string'), []);
    const textsOf = ({ lines }: MapCard) => lines.map((tokens) => tokens.map(({ text }) => text).join(''));

    expectSoundLayout(layout);
    expect(layout.cards.map(textsOf)).toEqual([['  interface Run { used: Lesson }'], ['interface Lesson { by: Stage } // both'], ['interface Stage {', '  a: string', '}'], ['type Id = string']]);
    expect(layout.paths).toHaveLength(2);
  });
});
