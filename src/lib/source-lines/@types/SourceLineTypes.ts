/** `before` holds the unchanged lines directly above it, nearest last, to find its place again. */
export interface ChangedLine {
  text:   string;
  before: string[];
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
