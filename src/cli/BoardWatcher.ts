import { FieldCheckUtil } from '../server/adapters/utils/FieldCheckUtil.ts';
import type { ServedChanges } from '../shared/board.ts';

const POLL_INTERVAL_MILLISECONDS = 2000;
const ANSWER_TIMEOUT_MILLISECONDS = 5000;

/** A board server that was started before this field existed does not send `opened`. */
type ChangesAnswer = Pick<ServedChanges, 'revision' | 'history'> & Partial<Pick<ServedChanges, 'opened'>>;

interface SeenBoard {
  boardFile: string | undefined;
  revision:  number;
}

const checkAnswer = FieldCheckUtil.objectWith({
  revision: FieldCheckUtil.wholeNumber,
  history:  FieldCheckUtil.listOf(FieldCheckUtil.objectWith({ revision: FieldCheckUtil.wholeNumber, kind: FieldCheckUtil.text, summary: FieldCheckUtil.text })),
  opened:   FieldCheckUtil.absentOr(FieldCheckUtil.objectWith({ boardFile: FieldCheckUtil.text, revision: FieldCheckUtil.wholeNumber, at: FieldCheckUtil.wholeNumber })),
});

/** Asks the board on a port for the requests that the owner made since the watcher started, each one time. */
export class BoardWatcher {
  private seen: SeenBoard | null = null;
  private hasPolled = false;
  private readonly startedAt = Date.now();

  constructor(private readonly port: number, private readonly answerTimeoutMilliseconds = ANSWER_TIMEOUT_MILLISECONDS) {}

  /** The new requests, a line for each; none while no board answers. */
  async poll(): Promise<string[]> {
    const isFirstPoll = !this.hasPolled;
    this.hasPolled = true;
    const seen = this.seen;
    const answer = await this.readAnswer(seen?.revision ?? Number.MAX_SAFE_INTEGER);

    if (!answer) return [];
    const { revision, history, opened } = answer;
    const boardFile = opened?.boardFile;

    if (seen && seen.boardFile === boardFile && seen.revision <= revision) {
      this.seen = { boardFile, revision };

      return history.flatMap((entry) => (entry.kind === 'request' ? [requestLine(entry.summary, entry.revision)] : []));
    }

    // A first poll can fail while the board runs already.
    if (isFirstPoll || (opened && opened.at < this.startedAt)) {
      this.seen = { boardFile, revision };

      return [];
    }

    // This server opened its board after the watcher started, so what was asked since then is new.
    this.seen = { boardFile, revision: opened?.revision ?? revision };

    return this.poll();
  }

  private async readAnswer(since: number): Promise<ChangesAnswer | null> {
    try {
      const response = await fetch(`http://127.0.0.1:${this.port}/api/changes?since=${since}`, { signal: AbortSignal.timeout(this.answerTimeoutMilliseconds) });

      if (!response.ok) return null;
      const content = await response.json();

      return checkAnswer(content, '') === null ? content : null;
    } catch {
      return null;
    }
  }
}

/** The one who reads the lines is woken for each line, so a request never takes two. */
function requestLine(summary: string, revision: number): string {
  return `The owner ${summary.replace(/[\s\p{Cc}]+/gu, ' ').trim()} (revision ${revision}).`;
}

/** Prints the requests until the process is stopped. */
export async function watchBoard(port: number): Promise<never> {
  const watcher = new BoardWatcher(port);

  for (;;) {
    for (const line of await watcher.poll()) console.log(line);
    await Bun.sleep(POLL_INTERVAL_MILLISECONDS);
  }
}
