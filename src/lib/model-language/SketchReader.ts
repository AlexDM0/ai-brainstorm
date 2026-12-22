import type { Field, Issue, Model, SketchReference, SourceRange, Token } from './@types/ModelLanguageTypes.ts';
import { VOCABULARY } from './constants/Vocabulary.ts';
import { reportIssue } from './ReportIssue.ts';

/** Where a type is written; `model` is set only for the fields directly in a model, to count them. */
interface Scope {
  path:      string;
  model:     Model | null;
  modelName: string | null;
}

const MAXIMUM_NESTED_TYPES = 100;
const NOT_READ = new Set(['space', 'comment', 'said']);
const TYPE_ENDS = new Set(['}', '|', '&', ',', ';', ')', ']', '>', '=', ':']);
const FIELD_ENDS = new Set(['}', ',', ';']);
const ENTRY_STARTS_AFTER = new Set(['{', ',', ';', ')']);

/** Reads the tokens of a sketch once, from top to bottom: gives each its final kind and collects what it comes across. */
export class SketchReader {
  readonly models:           Model[] = [];
  readonly fields:           Field[] = [];
  readonly issues:           Issue[] = [];
  readonly openTypes:        { token: Token; path: string }[] = [];
  readonly references:       Token[] = [];
  readonly sketchReferences: SketchReference[] = [];
  private readonly lines:    Token[][];
  private readonly tokens:   Token[];
  private position = 0;
  private nestedTypes = 0;

  constructor(lines: Token[][]) {
    this.lines = lines;
    this.tokens = lines.flat().filter(({ kind }) => !NOT_READ.has(kind));
  }

  read(): this {
    for (let token = this.take(); token; token = this.take()) this.readDeclaration(token);

    return this;
  }

  private readDeclaration(first: Token): void {
    if (first.text === ';' || first.text === ',') return;
    const starter = first.text === 'export' ? this.take() : first;

    if (!starter) return;

    if (!VOCABULARY.declarationKeywords.has(starter.text)) {
      reportIssue(this.issues, starter, starter.text === '}' ? { kind: 'closesNothing', bracket: '}' } : { kind: 'startsWithoutKeyword', text: starter.text });

      while (this.peek()?.line === starter.line) this.take();

      return;
    }

    starter.kind = 'keyword';
    const name = this.peek();

    if (name?.kind !== 'word' || name.line !== starter.line) {
      reportIssue(this.issues, starter, { kind: 'missingModelName', after: starter.text });

      if (this.isAt('=', starter.line)) this.take();

      if (this.isAt('{')) this.readMembers({ path: '', model: null, modelName: null });
      else this.skipLine(starter.line);

      return;
    }

    this.take();
    name.kind = 'name';
    const start = first.line === name.line ? first : starter;
    const model: Model = { name: name.text, ...rangeOf(start), fieldCount: 0 };

    if (this.models.some((other) => other.name === model.name)) reportIssue(this.issues, name, { kind: 'repeatedModel', model: model.name });
    this.models.push(model);

    if (this.isAt('extends')) this.readExtends(model);

    if (starter.text === 'type') this.readAlias(name, model);
    else this.readBody(name, model, starter.text === 'enum');
    this.endAtPreviousToken(model, name);
  }

  private readExtends(model: Model): void {
    const keyword = this.take();

    if (!keyword) return;
    keyword.kind = 'keyword';
    this.readTypeList(keyword, { path: model.name, model: null, modelName: model.name });
  }

  private readAlias(name: Token, model: Model): void {
    const scope = { path: model.name, model, modelName: model.name };

    if (this.isAt('=')) {
      this.readType(this.take() ?? name, scope);

      return;
    }

    const { line, start } = endOf(this.previousToken(name));

    reportIssue(this.issues, name, { kind: 'missingEquals', model: model.name }, 'error', this.isAt('{') ? [{ kind: 'addEquals', edit: { line, start, end: start, text: ' =' } }] : []);

    if (this.isAt('{')) this.readMembers(scope);
    else this.skipLine(name.line);
  }

  private readBody(name: Token, model: Model, isEnum: boolean): void {
    const following = this.peek();

    const brace = this.peek(1);

    if (following?.text === '=' && brace?.text === '{') {
      const end = brace.line === following.line ? brace.start : following.start + 1;

      reportIssue(this.issues, following, { kind: 'unexpectedText', text: '=' }, 'error', [{ kind: 'removeEquals', edit: { line: following.line, start: following.start, end, text: '' } }]);
      this.take();
    } else if (following?.text !== '{') {
      if (following?.line === name.line) reportIssue(this.issues, following, { kind: 'unexpectedText', text: following.text });
      else reportIssue(this.issues, name, { kind: 'missingBrace', model: model.name });

      while (this.peek()?.line === name.line && !this.isAt('{')) this.take();

      if (!this.isAt('{', name.line)) return;
    }

    if (isEnum) this.readEntries(model);
    else this.readMembers({ path: model.name, model, modelName: model.name });
  }

  private readEntries(model: Model): void {
    const opening = this.take();
    let field: Field | null = null;

    while (this.peek() && !this.isAt('}') && !this.isAtDeclaration()) {
      const previous = this.tokens[this.position - 1];
      const isInValue = previous?.kind === 'punctuation' && !ENTRY_STARTS_AFTER.has(previous.text);
      const entry = this.take();

      if (entry && !isInValue && (entry.kind === 'word' || (entry.kind === 'literal' && /^["']/.test(entry.text)))) {
        entry.kind = 'key';
        model.fieldCount += 1;
        field = this.addField(entry, { path: model.name, model, modelName: model.name });
      } else if (entry && field && entry.text !== ',' && entry.text !== ';') this.endAtPreviousToken(field, entry);
    }

    this.closeBlock(opening);
  }

  private readMembers(scope: Scope): void {
    const opening = this.take();
    const fields = new Set<string>();

    while (this.peek() && !this.isAt('}') && !this.isAtDeclaration()) this.readMember(scope, fields);
    this.closeBlock(opening);
  }

  private readMember(scope: Scope, names: Set<string>): void {
    const first = this.peek();

    if (this.isAt('readonly') && this.isFieldStart(this.peek(1), this.peek()?.line)) this.take();
    const key = this.take();

    if (!key || key.text === ',' || key.text === ';') return;

    if (!this.isFieldStart(key, key.line)) {
      reportIssue(this.issues, key, key.kind === 'unclosed' ? { kind: 'quoteNeverClosed' } : { kind: 'unexpectedText', text: key.text });
      this.skipLine(key.line);

      return;
    }

    const field = this.addField(first ?? key, scope);
    const name = key.text === '[' ? `[${this.readIndexKey(key)}]` : key.text.replace(/^["']|["']$/g, '');

    if (key.text !== '[') key.kind = 'key';

    if (names.has(name)) reportIssue(this.issues, key, { kind: 'repeatedField', field: name, model: scope.model?.name ?? null });
    names.add(name);

    if (scope.model) scope.model.fieldCount += 1;
    this.readFieldType(key, name, scope);
    this.endAtPreviousToken(field, key);
  }

  private readFieldType(key: Token, name: string, scope: Scope): void {
    if (this.isAt('?', key.line)) this.take();

    if (!this.isAt(':', key.line)) {
      const { line, start } = endOf(this.previousToken(key));

      reportIssue(this.issues, key, { kind: 'missingColon', after: name }, 'error', [{ kind: 'addColon', edit: { line, start, end: start, text: ':' } }]);
      this.skipLine(key.line);

      return;
    }

    const colon = this.take() ?? key;
    const typeStart = this.peek();

    if (!typeStart || typeStart.text === '}' || (typeStart.line !== colon.line && typeStart.text !== '|')) {
      reportIssue(this.issues, colon, { kind: 'missingType', after: ':' });

      return;
    }

    this.readType(colon, { path: scope.path && !name.startsWith('[') ? `${scope.path}.${name}` : scope.path + name, model: null, modelName: scope.modelName });
    const { line } = this.previousToken(colon);
    const remainder = this.peek();

    if (remainder?.line !== line || FIELD_ENDS.has(remainder.text)) return;
    reportIssue(this.issues, remainder, { kind: 'unexpectedText', text: remainder.text });
    this.skipLine(line);
  }

  /** The `key` of `[key: string]`. */
  private readIndexKey(opening: Token): string {
    const name = this.peek()?.line === opening.line && !this.isAt(']') ? this.take() : undefined;

    if (name?.kind === 'word') name.kind = 'key';

    if (this.isAt(':', opening.line)) this.readType(this.take() ?? opening, { path: '', model: null, modelName: null });

    while (this.peek()?.line === opening.line && !this.isAt(']') && !this.isAt('}')) this.take();

    if (this.isAt(']', opening.line)) this.take();

    return name?.text ?? '';
  }

  private addField(first: Token, { path, modelName }: Scope): Field {
    const field: Field = { ...rangeOf(first), modelName, parentPath: path.slice(modelName?.length ?? 0).replace(/^\./, '') };

    this.fields.push(field);

    return field;
  }

  private endAtPreviousToken(range: SourceRange, fallback: Token): void {
    const { line, start } = endOf(this.previousToken(fallback));

    range.endLine = line;
    range.end = start;
  }

  private closeBlock(opening: Token | undefined): void {
    if (this.isAt('}')) {
      this.take();

      return;
    }

    if (!opening) return;
    const { line } = this.previousToken(opening);
    const lastOnLine = this.lines[line]?.at(-1) ?? opening;

    reportIssue(this.issues, opening, { kind: 'neverClosed', bracket: '{' }, 'error', [{ kind: 'closeBrace', edit: { line, start: endOf(lastOnLine).start, end: null, text: '\n}' } }]);
  }

  private readTypeList(before: Token, scope: Scope): void {
    this.readType(before, scope);

    while (this.isAt(',')) this.readType(this.take() ?? before, scope);
  }

  private readType(before: Token, scope: Scope): void {
    let operator = this.isAt('|') ? this.take() ?? before : before;

    this.readSingleType(operator, scope);

    while (this.isAt('|') || this.isAt('&')) {
      operator = this.take() ?? operator;
      this.readSingleType(operator, scope);
    }
  }

  private readSingleType(before: Token, scope: Scope): void {
    const token = this.peek();

    if (!token || TYPE_ENDS.has(token.text) || this.isAtDeclaration() || this.isAtFieldBelow(before)) {
      reportIssue(this.issues, before, { kind: 'missingType', after: before.text });

      return;
    }

    if (this.nestedTypes === MAXIMUM_NESTED_TYPES) {
      reportIssue(this.issues, token, { kind: 'nestedTooDeep' });
      this.position = this.tokens.length;

      return;
    }

    this.nestedTypes += 1;

    if (token.text === '{') this.readMembers(scope);
    else this.readTypeFrom(token, { ...scope, model: null });

    while (this.isAt('[') && this.peek(1)?.text === ']') this.position += 2;
    this.nestedTypes -= 1;
  }

  private readTypeFrom(token: Token, scope: Scope): void {
    this.take();

    if (token.kind === 'literal') return;

    if (token.kind === 'word') this.readNamedType(token, scope);
    else if (token.kind === 'unclosed') reportIssue(this.issues, token, { kind: 'quoteNeverClosed' });
    else if (token.text === '(') this.readUntil(')', token, scope);
    else if (token.text === '[') this.readUntil(']', token, scope);
    else if (token.text === '?') {
      token.kind = 'open';
      this.openTypes.push({ token, path: scope.path });
    } else reportIssue(this.issues, token, { kind: 'unexpectedText', text: token.text });
  }

  private readNamedType(token: Token, scope: Scope): void {
    if (token.text === 'true' || token.text === 'false') token.kind = 'literal';
    else if (VOCABULARY.primitives.has(token.text) || VOCABULARY.containers.has(token.text)) token.kind = 'primitive';
    else if (this.isAt('.', token.line)) this.readSketchReference(token);
    else {
      token.kind = 'reference';
      this.references.push(token);
    }

    const opening = this.isAt('<') ? this.take() : undefined;

    if (opening) this.readUntil('>', opening, scope);
  }

  private readSketchReference(sketchToken: Token): void {
    this.take();
    sketchToken.kind = 'sketch';
    const modelToken = this.peek();

    if (modelToken?.kind !== 'word' || modelToken.line !== sketchToken.line) {
      reportIssue(this.issues, sketchToken, { kind: 'missingReferencedModel', codeName: sketchToken.text });

      return;
    }

    this.take();
    modelToken.kind = 'reference';
    this.sketchReferences.push({ sketchToken, modelToken });
  }

  private readUntil(closing: string, opening: Token, scope: Scope): void {
    if (!this.isAt(closing)) this.readTypeList(opening, scope);

    if (this.isAt(closing)) this.take();
    else reportIssue(this.issues, opening, { kind: 'neverClosed', bracket: opening.text });
  }

  private peek(ahead = 0): Token | undefined {
    return this.tokens[this.position + ahead];
  }

  private take(): Token | undefined {
    const token = this.tokens[this.position];

    if (token) this.position += 1;

    return token;
  }

  private previousToken(fallback: Token): Token {
    return this.tokens[this.position - 1] ?? fallback;
  }

  private isAt(text: string, line?: number): boolean {
    const token = this.peek();

    return token?.text === text && (line === undefined || token.line === line);
  }

  /** A model that starts here although the one above it is not closed yet; a field may be called `type` too. */
  private isAtDeclaration(): boolean {
    const [first, second, third] = this.tokens.slice(this.position, this.position + 3);

    if (!first || second?.kind !== 'word' || second.line !== first.line) return false;

    if (first.text === 'export') return VOCABULARY.declarationKeywords.has(second.text);

    if (first.text === 'type') return third?.text === '=';

    return first.text === 'interface' || first.text === 'enum';
  }

  /** In half-typed code the next field follows where a type should be. */
  private isAtFieldBelow(before: Token): boolean {
    const [first, second, third] = this.tokens.slice(this.position, this.position + 3);

    if (!first || first.line === before.line || !this.isFieldStart(first, first.line)) return false;

    return second?.text === ':' || (second?.text === '?' && third?.text === ':');
  }

  private isFieldStart(token: Token | undefined, line: number | undefined): boolean {
    return token !== undefined && token.line === line && (token.kind === 'word' || token.kind === 'literal' || token.text === '[');
  }

  /** Stops at a brace that closes the block. */
  private skipLine(line: number): void {
    while (this.peek()?.line === line && !this.isAt('}')) this.take();
  }
}

function rangeOf(token: Token): SourceRange {
  return { line: token.line, start: token.start, endLine: token.line, end: endOf(token).start };
}

function endOf(token: Token) {
  return { line: token.line, start: token.start + token.text.length };
}
