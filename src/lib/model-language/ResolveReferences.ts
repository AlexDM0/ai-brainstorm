import type { Fix, Issue, Model, SketchName, SketchReference, Token } from './@types/ModelLanguageTypes.ts';
import { VOCABULARY } from './constants/Vocabulary.ts';
import { reportIssue } from './ReportIssue.ts';

const SHORTEST_CORRECTED_NAME_LENGTH = 4;
const LONG_NAME_LENGTH = 9;
const MAXIMUM_TYPING_ERRORS = 1;
const MAXIMUM_TYPING_ERRORS_IN_LONG_NAME = 2;

/** Reports each bare name that is no model of this sketch, with the ways to make it one. */
export function resolveReferences(references: Token[], models: Model[], elsewhere: SketchName[], issues: Issue[]): void {
  const modelNames = new Set(models.map(({ name }) => name));

  for (const reference of references) {
    const name = reference.text;

    if (modelNames.has(name)) continue;
    const { line, start } = reference;
    const homes = elsewhere.filter((sketch) => sketch.modelNames.includes(name));
    const closestName = homes.length ? null : closestNameTo(name, [...VOCABULARY.primitives, ...modelNames]);
    const addModel: Fix = { kind: 'addModel', name, edit: { append: `\n\ninterface ${name} {\n  \n}` } };

    if (homes.length) {
      reportIssue(issues, reference, { kind: 'modelledElsewhere', name, homes }, 'hint', homes.map((sketch) => ({ kind: 'useSketch', sketch, edit: { line, start, end: start, text: `${sketch.codeName}.` } })));
    } else if (closestName) {
      reportIssue(issues, reference, { kind: 'unknownType', name }, 'error', [{ kind: 'useType', name: closestName, edit: { line, start, end: start + name.length, text: closestName } }, addModel]);
    } else {
      reportIssue(issues, reference, { kind: 'notModelledYet', name }, 'hint', [addModel]);
    }
  }
}

/** Leads each `LearningLoop.Lesson` to its sketch, or reports what is missing. */
export function resolveSketchReferences(sketchReferences: SketchReference[], elsewhere: SketchName[], issues: Issue[]): void {
  for (const { sketchToken, modelToken } of sketchReferences) {
    const sketch = elsewhere.find(({ codeName }) => codeName === sketchToken.text);

    if (!sketch) reportIssue(issues, sketchToken, { kind: 'unknownSketch', codeName: sketchToken.text });
    else if (sketch.modelNames.includes(modelToken.text)) modelToken.home = sketch;
    else reportIssue(issues, modelToken, { kind: 'notInSketch', name: modelToken.text, sketch }, 'hint');
  }
}

function closestNameTo(name: string, knownNames: string[]): string | null {
  let closest: string | null = null;
  let fewestErrors = Infinity;

  for (const knownName of knownNames) {
    const allowedErrors = knownName.length >= LONG_NAME_LENGTH ? MAXIMUM_TYPING_ERRORS_IN_LONG_NAME : MAXIMUM_TYPING_ERRORS;

    if (knownName.length < SHORTEST_CORRECTED_NAME_LENGTH || Math.abs(knownName.length - name.length) > allowedErrors) continue;
    const errors = typingErrorsBetween(knownName.toLowerCase(), name.toLowerCase());

    if (errors > allowedErrors || errors >= fewestErrors) continue;
    closest = knownName;
    fewestErrors = errors;
  }

  return closest;
}

/** The Levenshtein distance. */
function typingErrorsBetween(first: string, second: string): number {
  let previousRow = Array.from({ length: second.length + 1 }, (_, index) => index);

  for (let i = 1; i <= first.length; i++) {
    let left = i;
    const row = [left];

    for (let j = 1; j <= second.length; j++) {
      const above = previousRow[j] ?? 0;
      const diagonal = previousRow[j - 1] ?? 0;

      left = Math.min(left + 1, above + 1, diagonal + (first[i - 1] === second[j - 1] ? 0 : 1));
      row.push(left);
    }

    previousRow = row;
  }

  return previousRow[second.length] ?? 0;
}
