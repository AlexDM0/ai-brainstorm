import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { Board, Decision, Phase } from '../shared/board.ts';
import { exampleBoard } from './explore/testing/ExampleBoard.ts';
import { PhaseGate, whatComesBeforePlan } from './phaseGate.ts';
import { exampleDecision } from './testing/ExampleDecision.ts';
import { HOSTILE_TEXT, hostileTextIsLive } from './testing/HostileText.ts';

/** Under the Plan tab the page says what comes first, and that must agree with what Decide shows. Every change of the board builds the popover again, and a focus that lands on another button lets Enter press that one. */

describe('whatComesBeforePlan', () => {
  test('says that no decision was made only when there is none', () => {
    expect(whatComesBeforePlan(exampleBoard({}), [])).toBe('No decisions have been made yet.');
  });

  test('says that deciding has not started when there are decisions already', () => {
    const decisions = [exampleDecision('D1', { state: 'proposed' })];

    expect(whatComesBeforePlan(exampleBoard({ decisions }), decisions)).toBe('Deciding has not started yet.');
  });

  test('counts the open decisions once deciding has started', () => {
    const decisions = [exampleDecision('D1'), exampleDecision('D2')];

    expect(whatComesBeforePlan(exampleBoard({ decisions, decisionsStarted: true }), decisions)).toBe('2 decisions are still open.');
    expect(whatComesBeforePlan(exampleBoard({ decisions, decisionsStarted: true }), decisions.slice(1))).toBe('1 decision is still open.');
  });
});

describe('refresh', () => {
  const pageGlobals = { document: globalThis.document, window: globalThis.window, HTMLElement: globalThis.HTMLElement };
  let activeElement: FakeElement | null;
  let body: FakeElement;

  function moveFocusTo(element: FakeElement): void {
    activeElement = element;
  }

  /** Holds the buttons of its markup and the elements appended to it. An element that leaves the page loses the focus, as in a browser. */
  class FakeElement {
    readonly dataset:          Record<string, string> = {};
    readonly style = {};
    private readonly children: FakeElement[];
    private parent:            FakeElement | null = null;

    constructor(readonly markup: string) {
      for (const [, name = '', value = ''] of (/^<[^>]*>/.exec(markup)?.[0] ?? '').matchAll(/data-([a-z-]+)="([^"]*)"/g)) {
        this.dataset[name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())] = value;
      }

      this.children = markup.startsWith('<button') ? [] : [...markup.matchAll(/<button.*?<\/button>/g)].map(([button]) => new FakeElement(button));
    }

    append(child: FakeElement): void {
      child.parent = this;
      this.children.push(child);
    }

    remove(): void {
      if (activeElement && this.descendants().includes(activeElement)) activeElement = null;
      this.parent?.children.splice(this.parent.children.indexOf(this), 1);
    }

    focus(): void {
      moveFocusTo(this);
    }

    addEventListener(): void {}

    querySelector(selector: string): FakeElement | null {
      return this.querySelectorAll(selector)[0] ?? null;
    }

    querySelectorAll(selector: string): FakeElement[] {
      const sought = selector.startsWith('[') ? ` ${selector.slice(1, -1)}` : `<${selector} `;

      return this.descendants().filter((element) => element.markup.split('>')[0]?.includes(sought));
    }

    private descendants(): FakeElement[] {
      return this.children.flatMap((child) => [child, ...child.descendants()]);
    }
  }

  class FakeTemplate {
    innerHTML = '';

    get content() {
      return { firstElementChild: new FakeElement(this.innerHTML) };
    }
  }

  beforeEach(() => {
    activeElement = null;
    body = new FakeElement('<body>');

    Object.assign(globalThis, {
      document: {
        body,
        get activeElement() { return activeElement; },
        addEventListener: () => {},
        createElement:    () => new FakeTemplate(),
        querySelector:    () => null,
      },
      window:      { innerWidth: 1200 },
      HTMLElement: FakeElement,
    });
  });

  afterEach(() => {
    Object.assign(globalThis, pageGlobals);
  });

  const act = () => {};

  const buttonWith = (label: string) => body.querySelectorAll('button').find((button) => button.markup.includes(`>${label}<`));

  function gateOpenedOn(phase: Phase, board: Partial<Board>): PhaseGate {
    const phaseGate = new PhaseGate(() => {});
    phaseGate.request(phase, exampleBoard(board), act);

    return phaseGate;
  }

  function focusButton(label: string): FakeElement {
    const button = buttonWith(label);

    if (!button) throw new Error(`The popover has no button ${label}`);
    button.focus();

    return button;
  }

  const deciding = (...decisions: Decision[]): Partial<Board> => ({ decisions, decisionsStarted: true });
  const openDecision = exampleDecision('D1', { title: 'Costs' });
  const settledDecision = exampleDecision('D1', { state: 'decided' });

  const buttons: [label: string, phase: Phase, board: Partial<Board>][] = [
    ['Draft the decisions', 'decide', {}],
    ['Model the data first', 'decide', {}],
    ['Write the plan', 'plan', deciding(settledDecision)],
    ['D1 · Costs', 'plan', deciding(openDecision)],
    ['Go to Decide', 'plan', {}],
  ];

  test.each(buttons)('keeps the focus on "%s"', (label, phase, board) => {
    const phaseGate = gateOpenedOn(phase, board);
    const focused = focusButton(label);
    phaseGate.refresh(exampleBoard(board), act);

    expect(buttonWith(label)).not.toBe(focused);
    expect(activeElement).toBe(buttonWith(label)!);
  });

  test('keeps the focus on the link to the open decision when its title and the decisions after it change', () => {
    const phaseGate = gateOpenedOn('plan', deciding(openDecision));
    focusButton('D1 · Costs');
    phaseGate.refresh(exampleBoard(deciding({ ...openDecision, title: 'Yearly costs' }, exampleDecision('D2'))), act);

    expect(activeElement).toBe(buttonWith('D1 · Yearly costs')!);
  });

  const goneButtons: [label: string, phase: Phase, before: Partial<Board>, after: Partial<Board>, left: string][] = [
    ['Model the data first', 'decide', {}, { modelStarted: true }, 'Draft the decisions'],
    ['Write the plan', 'plan', deciding(settledDecision), deciding(openDecision), 'D1 · Costs'],
    ['D1 · Costs', 'plan', deciding(openDecision, exampleDecision('D2')), deciding(settledDecision, exampleDecision('D2')), 'D2 · D2'],
    ['Go to Decide', 'plan', {}, deciding(openDecision), 'D1 · Costs'],
  ];

  test.each(goneButtons)('gives the focus of "%s" to nothing else when it is gone', (label, phase, before, after, left) => {
    const phaseGate = gateOpenedOn(phase, before);
    focusButton(label);
    phaseGate.refresh(exampleBoard(after), act);

    expect(buttonWith(left)).toBeDefined();
    expect(activeElement).toBeNull();
  });

  test('gives the focus to nothing when the popover goes away', () => {
    const phaseGate = gateOpenedOn('decide', {});
    focusButton('Draft the decisions');
    phaseGate.refresh(exampleBoard(deciding(openDecision)), act);

    expect(phaseGate.isOpen()).toBe(false);
    expect(activeElement).toBeNull();
  });

  test.each(buttons)('leaves the focus where it is outside the popover with "%s", also on a button with the same key', (label, phase, board) => {
    const phaseGate = gateOpenedOn(phase, board);
    const outside = new FakeElement(buttonWith(label)!.markup);
    body.append(outside);
    outside.focus();
    phaseGate.refresh(exampleBoard(board), act);

    expect(activeElement).toBe(outside);
  });

  test('takes no focus when nothing had it', () => {
    gateOpenedOn('decide', {}).refresh(exampleBoard({}), act);

    expect(activeElement).toBeNull();
  });

  test('leaves one popover on the page', () => {
    gateOpenedOn('plan', {}).refresh(exampleBoard({}), act);

    expect(body.querySelectorAll('[data-phase="plan"]')).toHaveLength(1);
  });

  test('escapes the number of the open decision in the focus key', () => {
    gateOpenedOn('plan', deciding(exampleDecision(HOSTILE_TEXT)));

    expect(body.querySelectorAll('button').map((button) => hostileTextIsLive(button.markup))).toEqual([false]);
  });
});
