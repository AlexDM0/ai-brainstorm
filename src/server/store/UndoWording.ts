import type { Stay, StayReason } from './@types/UndoTypes.ts';

export interface UndoToTell {
  /** What the action did. */
  summary:        string;
  undone:         boolean;
  stays:          Pick<Stay, 'name' | 'reason'>[];
  decidingWentOn: boolean;
}

/** A note follows on what was undone; a reason tells why nothing was. */
interface StayWords {
  note:   string;
  reason: string;
}

const WORDS_FOR: Record<StayReason, (names: string) => StayWords> = {
  changedSince: (names) => ({ note: `kept what changed since in ${names}`, reason: `${names} changed since` }),
  nameIsTaken:  (names) => ({ note: `did not bring back ${names}, because another has that name now`, reason: `another has the name ${names} now` }),
  rowIsFull:    (names) => ({ note: `did not bring ${names} back to the possibilities, because that row is full`, reason: `the possibilities row has no room for ${names}` }),
};

const DECIDING_WENT_ON: StayWords = { note: 'kept the decisions, because deciding went on since', reason: 'deciding went on since' };

/** The history entry of an undo: what it took back, and what of the action stays. */
export function undoSentence({ summary, undone, stays, decidingWentOn }: UndoToTell): string {
  const reasons = [...new Set(stays.map(({ reason }) => reason))];
  const words = reasons.map((reason) => WORDS_FOR[reason](stays.filter((stay) => stay.reason === reason).map(({ name }) => `"${name}"`).join(', ')));

  if (decidingWentOn) words.push(DECIDING_WENT_ON);

  if (undone) return `undid: ${[summary, ...words.map(({ note }) => note)].join('; ')}`;

  return `could not undo, because ${words.map(({ reason }) => reason).join(' and ')}: ${summary}`;
}
