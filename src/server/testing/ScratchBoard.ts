import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Action, ActionResult, Author, Board, Decision, Idea, Research } from '../../shared/board.ts';
import type { JsonValue } from '../adapters/@types/FieldCheckTypes.ts';
import { readActionRequest } from '../adapters/requests/ActionRequest.ts';
import { BoardStore } from '../store/BoardStore.ts';

const SCRATCH_ROOT = resolve(import.meta.dir, '../../../.claude/.evidence/scratch');

/** An action as a request may bring it in: any field can be missing or hold anything. */
export interface RequestBody {
  type:            string;
  [field: string]: JsonValue;
}

/** A store on a board file of its own in the scratch folder, with short ways to ask it what a spec wants to know. */
export class ScratchBoard {
  readonly folder: string;
  store:           BoardStore;

  constructor(topic = 'Example topic') {
    mkdirSync(SCRATCH_ROOT, { recursive: true });
    this.folder = mkdtempSync(join(SCRATCH_ROOT, 'board-'));
    this.store = new BoardStore(this.file, topic);
    this.store.createMissingFile();
  }

  get file(): string {
    return join(this.folder, 'board.json');
  }

  get board(): Board {
    return this.store.current();
  }

  owner(...actions: Action[]): string[] {
    return this.store.apply(actions, 'owner').summaries;
  }

  claude(...actions: Action[]): string[] {
    return this.store.apply(actions, 'claude').summaries;
  }

  /** Sends actions the way a request brings them in, so a malformed one can be tried. */
  send(bodies: RequestBody[], actor: Author = 'claude'): ActionResult {
    return this.store.apply(readActionRequest({ actor, actions: structuredClone(bodies) }).actions, actor);
  }

  idea(id: string): Idea {
    return found(this.board.ideas, id);
  }

  decision(id: string): Decision {
    return found(this.board.decisions, id);
  }

  research(id: string): Research {
    return found(this.board.research, id);
  }

  links(): string[] {
    return this.board.links.map((link) => link.id);
  }

  writeFile(text: string): void {
    writeFileSync(this.file, text);
  }

  readFile(): string {
    return readFileSync(this.file, 'utf8');
  }

  /** What a restart of the server does. */
  reopen(topic = 'Unused topic'): BoardStore {
    this.store = new BoardStore(this.file, topic);

    return this.store;
  }

  remove(): void {
    rmSync(this.folder, { recursive: true, force: true });
  }
}

function found<Item extends { id: string }>(items: Item[], id: string): Item {
  const item = items.find((candidate) => candidate.id === id);

  if (!item) throw new Error(`There is no ${id} on the board`);

  return item;
}
