import type { Model } from './@types/ModelLanguageTypes.ts';

/** The model that is written around a place; two models can share a line. */
export function modelAt(models: Model[], line: number, start: number): Model | null {
  return models.find((model) => (line > model.line || (line === model.line && start >= model.start)) && (line < model.endLine || (line === model.endLine && start < model.end))) ?? null;
}
