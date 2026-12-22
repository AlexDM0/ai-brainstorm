/** Replaces the lines from `start` up to `end`: an insertion when those are the same, a deletion when `lines` is empty. */
export interface LineEdit {
  start:      number;
  end:        number;
  lines:      string[];
  /** The first line of the model that both sides have and the edit is in; null for an edit of whole models or between them. */
  modelStart: number | null;
}
