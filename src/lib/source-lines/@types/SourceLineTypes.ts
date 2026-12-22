/** `before` holds the unchanged lines directly above it, nearest last, to find its place again. */
export interface ChangedLine {
  text:     string;
  before:   string[];
  /** The names of its model before and after the change, only when `before` cannot tell since the first line of that model changed too. */
  inModel?: string[];
}

export interface LineChanges {
  added:   ChangedLine[];
  removed: ChangedLine[];
}

/** `changed` marks a line of the change itself: found again in the source, or put back into it. */
export interface SourceLine {
  text:    string;
  changed: boolean;
}

/** `modelsThatStay` names the models that a change added and that were edited since. */
export interface RevertedChange {
  source:         string;
  modelsThatStay: string[];
}
