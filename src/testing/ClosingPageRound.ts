import { ActionRefusedError } from '../page/api.ts';
import { SketchDrafts } from '../page/model/SketchDrafts.ts';
import { ScratchBoard } from '../server/testing/ScratchBoard.ts';
import { BoardActionError } from '../server/transaction/BoardActionError.ts';
import type { Action, ActionResult, Board, Sketch } from '../shared/board.ts';

const STEPS_PER_ROUND = 30;
const SETTLING_TURNS = 20;
const PROMISE_TURNS_PER_STEP = 12;
const CLASH_REFUSAL = 'newer than basedOn';
const FIRST_SOURCES =['', 'type Start = 1', 'type Start = 1\ntype Middle = 1\ntype End = 1'];

export interface RoundOptions {
  closings:  number;
  /** With `sent`, requests arrive in the order in which they were sent; with `any`, each can overtake the others. */
  delivery:  'sent' | 'any';
  /** Without a return, the closed page never sees what became of its last edits. */
  comesBack: boolean;
}

interface Request {
  arrive(): void;
  breakConnection(): void;
}

type RandomBelow = (limit: number) => number;

/** One sketch that User types in and Claude changes, over a connection that delays, reorders and loses, while the page closes and comes back. */
export class ClosingPageRound {
  private readonly scratch = new ScratchBoard();
  private readonly trail:  string[] = [];
  private readonly expectedLines = new Map<string, string>();
  private readonly deletedNames = new Set<string>();
  private readonly drafts: SketchDrafts;
  private requests:        Request[] = [];
  private answers:         (() => void)[] = [];
  private boards:          Board[] = [];
  private flushPlanned:    (() => void) | null = null;
  private pageIsOpen = true;
  private closingsLeft:    number;
  private lineCount = 0;
  private lastClosingClashed = false;

  constructor(private readonly randomBelow: RandomBelow, private readonly options: RoundOptions) {
    this.closingsLeft = options.closings;
    this.scratch.owner({ type: 'startModelling' });
    const source = this.oneOf(FIRST_SOURCES);
    this.scratch.claude({ type: 'editSketch', sketch: 'sketch-1', source, basedOn: this.sketch.revision });
    this.trail.push(`start ${JSON.stringify(source)}`);

    for (const line of linesOf(source)) this.expectedLines.set(nameOf(line), line);

    this.drafts = new SketchDrafts({
      server:           { send: (actions) => this.request(actions), readBoard: async () => this.scratch.board },
      whenTypingPauses: (flush) => {
        this.flushPlanned = flush;

        return () => {
          this.flushPlanned = null;
        };
      },
      onMerged:  () => {},
      onFailure: () => {},
    });
    this.drafts.receive(this.scratch.board);
    this.scratch.store.subscribe((board) => {
      if (this.pageIsOpen) this.boards.push(board);
    });
  }

  /** What went wrong, with the steps that led to it; null when every edit landed one time. */
  async problem(): Promise<string | null> {
    try {
      for (let i = 0; i < STEPS_PER_ROUND; i++) {
        this.takeStep();
        await promisesSettle();
      }

      await this.settle();
      const problems = this.problems();

      return problems.length === 0 ? null : [...problems, ...this.trail].join('\n');
    } finally {
      this.scratch.remove();
    }
  }

  private get sketch(): Sketch {
    const [sketch] = this.scratch.board.sketches;

    if (!sketch) throw new Error('The sketch of the round is gone');

    return sketch;
  }

  private get text(): string {
    return this.drafts.textOf(this.sketch);
  }

  private takeStep(): void {
    const steps = [() => this.claudeAddsLine(), () => this.requestArrives(), () => this.requestArrives()];

    if (this.pageIsOpen) {
      steps.push(() => this.userEdits(), () => this.userEdits(), () => this.typingPauses(), () => this.typingPauses(), () => this.boardArrives(), () => this.answerArrives());

      if (this.closingsLeft > 0) steps.push(() => this.close());
    } else if (this.options.comesBack || this.closingsLeft > 0) {
      steps.push(() => this.comeBack());
    }

    this.oneOf(steps)();
  }

  private async settle(): Promise<void> {
    while (this.closingsLeft > 0) {
      if (!this.pageIsOpen) this.comeBack();
      this.userEdits();
      this.close();
      await promisesSettle();
    }

    if (this.options.comesBack && !this.pageIsOpen) this.comeBack();

    for (let i = 0; i < SETTLING_TURNS; i++) {
      while (this.requests.length > 0) this.requestArrives();

      while (this.pageIsOpen && this.boards.length + this.answers.length > 0) {
        if (this.randomBelow(2) === 0) this.boardArrives();
        else this.answerArrives();
        await promisesSettle();
      }

      if (this.pageIsOpen) this.typingPauses();
      await promisesSettle();
    }
  }

  private userEdits(): void {
    const lines = editedLinesOf(this.text);
    const ownLines = lines.filter((line) => line.startsWith('type User'));
    const kind = ownLines.length === 0 ? 0 : this.randomBelow(4);

    if (kind <= 1) {
      this.writeLines(this.withNewLine(lines, 'User'), 'adds');
    } else {
      const line = this.oneOf(ownLines);
      const longerLine = `${line}2`;

      if (kind === 2) {
        this.expectedLines.set(nameOf(line), longerLine);
        this.writeLines(lines.map((other) => (other === line ? longerLine : other)), 'extends');
      } else {
        this.expectedLines.delete(nameOf(line));
        this.deletedNames.add(nameOf(line));
        this.writeLines(lines.filter((other) => other !== line), 'deletes');
      }
    }
  }

  private writeLines(lines: string[], verb: string): void {
    this.trail.push(`User ${verb}: ${JSON.stringify(lines)}`);
    this.drafts.write('sketch-1', lines.join('\n'));
  }

  private claudeAddsLine(): void {
    if (this.randomBelow(2) === 0) return;
    const source = this.withNewLine(editedLinesOf(this.sketch.source), 'Claude').join('\n');
    this.scratch.claude({ type: 'proposeSketchChange', sketch: 'sketch-1', source, basedOn: this.sketch.revision, result: 'Added a line' });
    this.trail.push(`Claude: ${this.serverState()}`);
  }

  private withNewLine(lines: string[], author: string): string[] {
    this.lineCount += 1;
    const line = `type ${author}${this.lineCount} = 1`;
    this.expectedLines.set(nameOf(line), line);

    const place = this.randomBelow(lines.length + 1);

    return [...lines.slice(0, place), line, ...lines.slice(place)];
  }

  private typingPauses(): void {
    this.flushPlanned?.();
  }

  private boardArrives(): void {
    const board = this.boards.shift();

    if (!board) return;
    this.drafts.receive(board);
    this.trail.push(`page takes in revision ${board.revision}: ${JSON.stringify(this.text)}`);
  }

  private answerArrives(): void {
    this.answers.shift()?.();
  }

  private request(actions: Action[]): Promise<ActionResult> {
    this.trail.push(`page sends ${JSON.stringify(actions)}`);

    return new Promise((resolve, reject) => {
      this.requests.push({
        arrive: () => {
          const answer = this.serverAnswer(actions);
          this.answers.push(() => (answer instanceof Error ? reject(answer) : resolve(answer)));
        },
        breakConnection: () => reject(new Error('offline')),
      });
    });
  }

  private serverAnswer(actions: Action[]): ActionResult | ActionRefusedError {
    try {
      const answer = this.scratch.store.apply(actions, 'owner');
      this.trail.push(`lands ${editIdsOf(actions)}: ${this.serverState()}`);

      return answer;
    } catch (error) {
      if (!(error instanceof BoardActionError)) throw error;
      this.trail.push(`refused ${editIdsOf(actions)}: ${error.message}`);

      return new ActionRefusedError(error.message);
    }
  }

  private requestArrives(): void {
    const index = this.options.delivery === 'sent' ? 0 : this.randomBelow(this.requests.length);
    const [request] = this.requests.splice(index, 1);
    request?.arrive();
  }

  /** The browser may cut off what is under way, before or after it reached the server; the closing edits go out by themselves. */
  private close(): void {
    this.trail.push('page closes');
    this.closingsLeft -= 1;
    const closingsLeft = this.closingsLeft;
    this.lastClosingClashed = false;
    this.pageIsOpen = false;
    this.boards = [];
    const isCutOff = this.randomBelow(3) > 0;
    const underWay = this.requests;

    if (isCutOff) {
      for (const request of underWay) request.breakConnection();
      this.requests = this.randomBelow(2) === 0 ? [] : underWay;
    }

    for (const edit of this.drafts.unsentEdits()) {
      this.trail.push(`page sends ${JSON.stringify(edit)}`);
      this.requests.push({
        arrive: () => {
          const answer = this.serverAnswer([edit]);

          if (closingsLeft === this.closingsLeft) this.lastClosingClashed = answer instanceof Error && answer.message.includes(CLASH_REFUSAL);
        },
        breakConnection: () => {},
      });
    }
  }

  private comeBack(): void {
    this.trail.push('page comes back');
    this.pageIsOpen = true;
    this.boards = [this.scratch.board];
  }

  private problems(): string[] {
    const { source } = this.sketch;
    const lines = linesOf(source);
    const names = lines.map(nameOf);
    const repeated = names.filter((name, index) => names.indexOf(name) !== index).map((name) => `${name} is there more than once`);
    // Where User and Claude changed the same lines the last edit is refused by contract, and a page that is gone cannot merge it.
    const lastWordsAreRefused = !this.pageIsOpen && this.lastClosingClashed;
    const lost = lastWordsAreRefused ? [] : [...this.expectedLines.values()].flatMap((line) => (lines.includes(line) ? [] : [`"${line}" is lost`]));
    const cameBack = lastWordsAreRefused ? [] : names.filter((name) => this.deletedNames.has(name)).map((name) => `${name} came back`);
    const differs = this.pageIsOpen && this.text !== source ? ['the page and the server differ'] : [];

    return [...repeated, ...lost, ...cameBack, ...differs];
  }

  private serverState(): string {
    return `revision ${this.sketch.revision} ${JSON.stringify(this.sketch.source)}`;
  }

  private oneOf<Item>(items: Item[]): Item {
    const item = items[this.randomBelow(items.length)];

    if (item === undefined) throw new Error('There is nothing to choose from');

    return item;
  }
}

async function promisesSettle(): Promise<void> {
  for (let i = 0; i < PROMISE_TURNS_PER_STEP; i++) await Promise.resolve();
}

/** With the empty lines: a merge puts one between two texts, and to take it out would be an edit of its own. */
function editedLinesOf(source: string): string[] {
  return source === '' ? [] : source.split('\n');
}

function linesOf(source: string): string[] {
  return source.split('\n').filter((line) => line !== '');
}

function nameOf(line: string): string {
  return line.split(' ')[1] ?? line;
}

function editIdsOf(actions: Action[]): string {
  return actions.map((action) => (action.type === 'editSketch' ? action.editId : action.type)).join(', ');
}
