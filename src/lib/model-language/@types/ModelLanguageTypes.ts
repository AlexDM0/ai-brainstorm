export type TokenKind =
  | 'space' | 'comment' | 'literal' | 'unclosed' | 'word' | 'punctuation' | 'said' | 'keyword' | 'primitive' | 'name' | 'key'
  | 'reference' | 'sketch' | 'open';

export type IssueLevel = 'error' | 'hint';

/** A sketch as others see it. */
export interface SketchName {
  id:         string;
  name:       string;
  codeName:   string;
  modelNames: string[];
}

export interface NamedSource {
  id:       string;
  name:     string;
  codeName: string;
  source:   string;
}

export interface Token {
  text:   string;
  kind:   TokenKind;
  line:   number;
  start:  number;
  issue?: IssueLevel;
  /** The other sketch a `LearningLoop.Lesson` reference leads to, on its `Lesson` token. */
  home?:  SketchName;
}

export type IssueReason =
  | { kind: 'unexpectedText'; text: string }
  | { kind: 'startsWithoutKeyword'; text: string }
  | { kind: 'closesNothing'; bracket: string }
  | { kind: 'neverClosed'; bracket: string }
  | { kind: 'quoteNeverClosed' }
  | { kind: 'nestedTooDeep' }
  | { kind: 'missingModelName'; after: string }
  | { kind: 'missingEquals'; model: string }
  | { kind: 'missingBrace'; model: string }
  | { kind: 'missingColon'; after: string }
  | { kind: 'missingType'; after: string }
  | { kind: 'missingReferencedModel'; codeName: string }
  | { kind: 'repeatedModel'; model: string }
  /** `model` is null for a field of an object inside a model. */
  | { kind: 'repeatedField'; field: string; model: string | null }
  | { kind: 'unknownType'; name: string }
  | { kind: 'notModelledYet'; name: string }
  | { kind: 'modelledElsewhere'; name: string; homes: SketchName[] }
  | { kind: 'unknownSketch'; codeName: string }
  | { kind: 'notInSketch'; name: string; sketch: SketchName };

export type FixPurpose =
  | { kind: 'addColon' }
  | { kind: 'addEquals' }
  | { kind: 'removeEquals' }
  | { kind: 'closeBrace' }
  | { kind: 'useType'; name: string }
  | { kind: 'useSketch'; sketch: SketchName }
  | { kind: 'addModel'; name: string };

/** `end: null` is the end of the line. */
export type FixEdit = { line: number; start: number; end: number | null; text: string } | { append: string };

export type Fix = FixPurpose & { edit: FixEdit };

export interface Issue {
  line:   number;
  start:  number;
  end:    number;
  reason: IssueReason;
  level:  IssueLevel;
  fixes:  Fix[];
}

/** From `start` on `line` up to `end` on `endLine`. */
export interface SourceRange {
  line:    number;
  start:   number;
  endLine: number;
  end:     number;
}

export interface Model extends SourceRange {
  name:       string;
  /** The fields directly in the model. */
  fieldCount: number;
}

/** A field at any depth, or an entry of an enum. */
export interface Field extends SourceRange {
  /** Null in a model without a name. */
  modelName:  string | null;
  /** The field it is written in: `source` for the `kind` of `source: { kind: string }`, empty for one directly in the model. */
  parentPath: string;
}

/** A `?` where a type belongs: `path` is `Lesson.keepFor`, `note` the text of the comment on that line. */
export interface OpenPoint {
  line: number;
  path: string;
  note: string | null;
}

export interface SketchReference {
  sketchToken: Token;
  modelToken:  Token;
}

export interface ParsedSketch {
  lines:            Token[][];
  models:           Model[];
  /** From top to bottom, each before the fields inside it. */
  fields:           Field[];
  issues:           Issue[];
  openPoints:       OpenPoint[];
  sketchReferences: SketchReference[];
}
