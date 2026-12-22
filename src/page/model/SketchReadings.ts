import { type ParsedSketch, parseSketches } from '../../lib/model-language/ModelLanguageInterface.ts';
import type { Sketch } from '../../shared/board.ts';
import type { MapGuest } from './MapLayout.ts';

/** A sketch with its text as this page has it, and what the language reads in it. */
export interface SketchReading {
  sketch:     Sketch;
  parsed:     ParsedSketch;
  errorCount: number;
}

export function sketchReadings(sketches: Sketch[]): SketchReading[] {
  const parsedSketches = parseSketches(sketches);

  return sketches.flatMap((sketch) => {
    const parsed = parsedSketches.get(sketch.id);

    return parsed ? [{ sketch, parsed, errorCount: parsed.issues.filter((issue) => issue.level === 'error').length }] : [];
  });
}

/** The models of other sketches that refer to one in this sketch. */
export function outsideReferencesTo(sketchId: string, readings: SketchReading[]): MapGuest[] {
  return readings.flatMap(({ sketch, parsed }) => {
    if (sketch.id === sketchId) return [];

    return parsed.sketchReferences.flatMap(({ modelToken }) => {
      if (modelToken.home?.id !== sketchId) return [];
      const model = parsed.models.find((candidate) => modelToken.line >= candidate.line && modelToken.line <= candidate.endLine);

      return model ? [{ sketchId: sketch.id, sketchName: sketch.name, name: model.name, target: modelToken.text }] : [];
    });
  });
}
