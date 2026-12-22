import type { Model } from './@types/ModelLanguageTypes.ts';

/** The model that a place belongs to; two models can share a line. What follows a model on its last line belongs to it too. */
export function modelAt(models: Model[], line: number, start: number): Model | null {
  return models.filter((model) => (line > model.line || (line === model.line && start >= model.start)) && line <= model.endLine).at(-1) ?? null;
}
