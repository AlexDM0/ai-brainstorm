import { sketchCodeName } from '../../../lib/model-language/ModelLanguageInterface.ts';
import type { Sketch } from '../../../shared/board.ts';

const FALLBACK_CODE_NAME = 'Sketch';

function firstFree(base: string, separator: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  let suffix = 2;

  while (taken.has(`${base}${separator}${suffix}`)) suffix += 1;

  return `${base}${separator}${suffix}`;
}

function defaultName(sketches: Sketch[]): string {
  const taken = new Set(sketches.map((sketch) => sketch.name));
  let position = sketches.length + 1;

  while (taken.has(`Sketch ${position}`)) position += 1;

  return `Sketch ${position}`;
}

function copyName(name: string, sketches: Sketch[]): string {
  return firstFree(`${name} copy`, ' ', new Set(sketches.map((sketch) => sketch.name)));
}

function freeCodeName(name: string, sketches: Sketch[]): string {
  return firstFree(sketchCodeName(name) || FALLBACK_CODE_NAME, '', new Set(sketches.map((sketch) => sketch.codeName)));
}

function freeId(name: string, taken: ReadonlySet<string>): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  return firstFree(slug || 'sketch', '-', taken);
}

/** Gives sketches free names, code names and ids. */
export const SketchNameUtil = { defaultName, copyName, freeCodeName, freeId } as const;
