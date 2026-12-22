import type { Model, ParsedSketch, Token } from '../../lib/model-language/ModelLanguageInterface.ts';

/** A model of another sketch that refers to `target`, a model in the sketch on the map. */
export interface MapGuest {
  sketchId:   string;
  sketchName: string;
  name:       string;
  target:     string;
}

export interface MapCard {
  key:       string;
  name:      string;
  lines:     Token[][];
  /** The line in the source its first line is; null on a guest card. */
  firstLine: number | null;
  /** The other sketch the model belongs to; null for a model of this sketch. */
  guest:     { id: string; name: string } | null;
  column:    number;
  left:      number;
  top:       number;
  width:     number;
  height:    number;
}

export interface MapLayout {
  cards:  MapCard[];
  /** The `d` of one SVG path per reference, arrowhead included. */
  paths:  string[];
  width:  number;
  height: number;
}

interface CardLink {
  from: MapCard;
  row:  number;
  to:   MapCard;
}

const ROW_HEIGHT_PIXELS = 20;
const CARD_PADDING_PIXELS = 10;
const CARD_GAP_PIXELS = 28;
const COLUMN_GAP_PIXELS = 64;
const LEFT_MARGIN_PIXELS = 48;
const RIGHT_MARGIN_PIXELS = 40;
const VERTICAL_MARGIN_PIXELS = 24;
const MINIMUM_CARD_WIDTH_PIXELS = 210;
const CHARACTER_WIDTH_PIXELS = 6.95;
const TEXT_MARGIN_PIXELS = 30;
const GUEST_HEIGHT_PIXELS = 56;
const DETOUR_GAP_PIXELS = 9;
const FIRST_DETOUR_PIXELS = 14;
const SELF_REFERENCE_REACH_PIXELS = 14;
const ARROWHEAD_LENGTH_PIXELS = 6;
const ARROWHEAD_HALF_WIDTH_PIXELS = 4;
const ENTRY_LANES = { count: 4, firstPixels: 14, gapPixels: 8 } as const;
const EXIT_LANES = { count: 3, firstPixels: 10, gapPixels: 7 } as const;
const ARRIVALS = { count: 3, gapPixels: 7 } as const;

/** Places the models in columns, each to the right of what refers to it, and routes the lines between them. */
export function layoutMap(parsed: ParsedSketch, guests: MapGuest[]): MapLayout {
  const cardByKey = modelCards(parsed);
  const links = linksFromModels(cardByKey);

  assignColumns([...cardByKey.values()], links);
  links.push(...linksFromGuests(guests, cardByKey));
  const cards = [...cardByKey.values()];

  if (!cards.length) return { cards, paths: [], width: 0, height: 0 };
  const detours = links.filter(takesDetour).length;
  const { width, height } = placeCards(cards, VERTICAL_MARGIN_PIXELS + detours * DETOUR_GAP_PIXELS);

  return { cards, paths: routeLinks(links), width, height };
}

function modelCards({ models, lines }: ParsedSketch): Map<string, MapCard> {
  const cardByKey = new Map<string, MapCard>();

  for (const [index, model] of models.entries()) {
    const { name, line } = model;
    const key = cardByKey.has(name) ? `${name} ${cardByKey.size}` : name;

    cardByKey.set(key, createCard({ key, name, lines: linesOfModel(model, models[index - 1], models[index + 1], lines), firstLine: line, guest: null }));
  }

  return cardByKey;
}

/** Whole lines, cut only where a model shares one with the model before or after it. */
function linesOfModel({ line, start, endLine }: Model, previous: Model | undefined, next: Model | undefined, lines: Token[][]): Token[][] {
  const from = previous?.endLine === line ? start : 0;
  const to = next?.line === endLine ? next.start : Infinity;

  return lines.slice(line, endLine + 1).map((tokens, row) => {
    const own = tokens.filter((token) => (row > 0 || token.start >= from) && (line + row < endLine || token.start < to));

    return to !== Infinity && line + row === endLine && own.at(-1)?.kind === 'space' ? own.slice(0, -1) : own;
  });
}

function createCard(card: Pick<MapCard, 'key' | 'name' | 'lines' | 'firstLine' | 'guest'>): MapCard {
  return { ...card, column: -1, left: 0, top: 0, width: 0, height: 0 };
}

function createGuestCard(key: string, name: string, sketch: { id: string; name: string }): MapCard {
  return createCard({ key, name, lines: [[{ text: name, kind: 'reference', line: 0, start: 0 }]], firstLine: null, guest: { id: sketch.id, name: sketch.name } });
}

/** One link per line of a model and what it refers to; adds a card for each model of another sketch. */
function linksFromModels(cardByKey: Map<string, MapCard>): CardLink[] {
  const links: CardLink[] = [];
  const cards = [...cardByKey.values()];

  for (const from of cards) {
    for (const [row, tokens] of from.lines.entries()) {
      const targets = new Set<MapCard>();

      for (const token of tokens) {
        if (token.kind !== 'reference') continue;
        const key = token.home ? `${token.home.id}.${token.text}` : token.text;

        if (token.home && !cardByKey.has(key)) cardByKey.set(key, createGuestCard(key, token.text, token.home));
        const target = cardByKey.get(key);

        if (target) targets.add(target);
      }

      links.push(...[...targets].map((to) => ({ from, row, to })));
    }
  }

  return links;
}

function linksFromGuests(guests: MapGuest[], cardByKey: Map<string, MapCard>): CardLink[] {
  const links: CardLink[] = [];

  for (const { sketchId, sketchName, name, target } of guests) {
    const to = cardByKey.get(target);

    if (!to || to.guest) continue;
    const key = `${sketchId}.${name}`;
    const from = cardByKey.get(key) ?? createGuestCard(key, name, { id: sketchId, name: sketchName });

    if (!cardByKey.has(key)) from.column = Math.max(0, to.column - 1);
    cardByKey.set(key, from);

    if (!links.some((link) => link.from === from && link.to === to)) links.push({ from, row: 0, to });
  }

  return links;
}

/** Starts at the models nothing refers to; what is left after those is in a cycle and starts anywhere. */
function assignColumns(cards: MapCard[], links: CardLink[]): void {
  const referredTo = new Set(links.flatMap(({ from, to }) => (from === to ? [] : [to])));
  const starts = cards.filter((card) => !card.guest && !referredTo.has(card));

  for (const start of [...starts, ...cards]) {
    if (start.column >= 0) continue;
    start.column = 0;

    // The queue grows while it is walked.
    const queue = [start];

    for (const card of queue) {
      for (const { from, to } of links) {
        if (from !== card || to.column >= 0) continue;
        to.column = card.column + 1;
        queue.push(to);
      }
    }
  }
}

function placeCards(cards: MapCard[], top: number) {
  const columns = Array.from({ length: Math.max(...cards.map(({ column }) => column)) + 1 }, (_, column) => cards.filter((card) => card.column === column));
  let left = LEFT_MARGIN_PIXELS;

  for (const column of columns) {
    const width = Math.max(MINIMUM_CARD_WIDTH_PIXELS, ...column.map(textWidthOf));

    for (const card of column) {
      card.left = left;
      card.width = width;
      card.height = card.guest ? GUEST_HEIGHT_PIXELS : card.lines.length * ROW_HEIGHT_PIXELS + CARD_PADDING_PIXELS * 2;
    }

    left += width + COLUMN_GAP_PIXELS;
  }

  const heights = columns.map((column) => column.reduce((total, { height }) => total + height + CARD_GAP_PIXELS, -CARD_GAP_PIXELS));
  const tallest = Math.max(...heights);

  for (const [index, column] of columns.entries()) {
    let cardTop = top + (tallest - (heights[index] ?? tallest)) / 2;

    for (const card of column) {
      card.top = cardTop;
      cardTop += card.height + CARD_GAP_PIXELS;
    }
  }

  return { width: left - COLUMN_GAP_PIXELS + RIGHT_MARGIN_PIXELS, height: top + tallest + VERTICAL_MARGIN_PIXELS };
}

function textWidthOf({ lines, guest }: MapCard): number {
  const lengths = lines.map((tokens) => tokens.reduce((total, { text }) => total + text.length, 0));

  return Math.ceil(Math.max(guest?.name.length ?? 0, ...lengths) * CHARACTER_WIDTH_PIXELS) + TEXT_MARGIN_PIXELS;
}

/** A line that is not to the next column or within one runs above all cards. */
function takesDetour({ from, to }: CardLink): boolean {
  return to.column !== from.column && to.column !== from.column + 1;
}

/** Lines that share a gap between columns, or arrive at one card, each get a lane of their own as far as those go. */
function routeLinks(links: CardLink[]): string[] {
  const takeEntryLane = createCounter<number>();
  const takeExitLane = createCounter<number>();
  const takeArrival = createCounter<MapCard>();
  let detours = 0;

  return links.map((link) => {
    const { from, row, to } = link;
    const startY = middleOfRow(from, row);
    const endY = middleOfRow(to, 0) + (takeArrival(to) % ARRIVALS.count) * ARRIVALS.gapPixels - (to.guest ? ARRIVALS.gapPixels : 0);
    const right = from.left + from.width;

    if (from === to) return `M${right} ${startY}H${right + SELF_REFERENCE_REACH_PIXELS}V${endY}H${right}${arrowhead(right, endY, 1)}`;
    const entryX = to.left - ENTRY_LANES.firstPixels - (takeEntryLane(to.column) % ENTRY_LANES.count) * ENTRY_LANES.gapPixels;
    const arrival = `H${entryX}V${endY}H${to.left}${arrowhead(to.left, endY, -1)}`;

    if (to.column === from.column) return `M${from.left} ${startY}${arrival}`;

    if (!takesDetour(link)) return `M${right} ${startY}${arrival}`;
    const exitX = right + EXIT_LANES.firstPixels + (takeExitLane(from.column) % EXIT_LANES.count) * EXIT_LANES.gapPixels;

    return `M${right} ${startY}H${exitX}V${FIRST_DETOUR_PIXELS + detours++ * DETOUR_GAP_PIXELS}${arrival}`;
  });
}

/** Points at `x`; the side is 1 when the line comes from the right, -1 from the left. */
function arrowhead(x: number, y: number, side: 1 | -1): string {
  const backX = x + side * ARROWHEAD_LENGTH_PIXELS;

  return `M${backX} ${y - ARROWHEAD_HALF_WIDTH_PIXELS}L${x} ${y}L${backX} ${y + ARROWHEAD_HALF_WIDTH_PIXELS}`;
}

function middleOfRow(card: MapCard, row: number): number {
  return card.top + (card.guest ? GUEST_HEIGHT_PIXELS / 2 : CARD_PADDING_PIXELS + (row + 0.5) * ROW_HEIGHT_PIXELS);
}

/** Tells how many times it was asked for the same key before. */
function createCounter<Key>(): (key: Key) => number {
  const counts = new Map<Key, number>();

  return (key) => {
    const count = counts.get(key) ?? 0;

    counts.set(key, count + 1);

    return count;
  };
}
