import { modelBlocks } from '../ModelBlocks.ts';

type Random = (limit: number) => number;

/** The fields of each model by its name, in the order of the source. */
export type Models = Map<string, string[]>;

const NAMES = ['Run', 'Stage', 'Note', 'Goal', 'Lesson', 'Person'];
const FIELD_NAMES = ['id', 'key', 'text', 'user', 'at'];
const FIELD_TYPES = ['string', 'number'];
const MOST_MODELS = 4;
const MOST_FIELDS = 4;
const MOST_EDITS = 4;

/** For the specs: models from so few names and fields that nearly every line has a look-alike in another model. */
export function randomModels(random: Random): Models {
  const names = [...NAMES].sort(() => random(3) - 1).slice(0, 1 + random(MOST_MODELS));

  return new Map(names.map((name) => [name, randomFields(random)]));
}

/** Adds, changes and deletes fields, and either adds models or deletes them: both at once can look the same as a new name. */
export function editedModels(random: Random, models: Models): Models {
  const edited = [...models].map(([name, fields]) => ({ name, fields: [...fields] }));
  const deletesModels = random(3) === 0;

  for (let edit = 1 + random(MOST_EDITS); edit > 0; edit--) {
    const model = edited[random(edited.length)];
    const kind = random(6);

    if (kind === 0 && deletesModels) edited.splice(random(edited.length), 1);
    else if (kind === 0) {
      const name = NAMES.find((candidate) => !models.has(candidate) && edited.every((other) => other.name !== candidate));

      if (name !== undefined) edited.splice(random(edited.length + 1), 0, { name, fields: randomFields(random) });
    } else if (model) {
      const place = random(model.fields.length + 1);
      const field = randomFields(random)[0] ?? '';

      if (!model.fields.includes(field)) model.fields.splice(place, kind < 3 ? 0 : 1, ...(kind < 5 ? [field] : []));
    }
  }

  return new Map(edited.map(({ name, fields }) => [name, fields]));
}

/** Half of the time one model gets another place. */
export function reorderedModels(random: Random, models: Models): Models {
  const reordered = [...models];
  const moved = random(2) === 0 ? reordered.splice(random(reordered.length), 1) : [];

  reordered.splice(random(reordered.length + 1), 0, ...moved);

  return new Map(reordered);
}

export function sourceOfModels(models: Models): string {
  return [...models].map(([name, fields]) => [`interface ${name} {`, ...fields, '}'].join('\n')).join('\n\n');
}

export function modelsOfSource(source: string): Models {
  const lines = source.split('\n');

  return new Map(modelBlocks(lines).map(({ name, start, end }) => [name, lines.slice(start + 1, end - 1)]));
}

/** What no closed model holds, apart from blank lines. */
export function linesOutsideModels(source: string): string[] {
  const lines = source.split('\n');
  const models = modelBlocks(lines).filter(({ isClosed }) => isClosed);

  return lines.filter((line, index) => line.trim() && models.every(({ start, end }) => index < start || index >= end));
}

function randomFields(random: Random): string[] {
  const names = FIELD_NAMES.filter(() => random(2)).slice(0, MOST_FIELDS);

  return (names.length > 0 ? names : ['id']).map((name) => `  ${name}: ${FIELD_TYPES[random(FIELD_TYPES.length)]}`);
}

/** Moves fields within their models, and changes or adds one now and then. */
export function modelsWithMovedFields(random: Random, models: Models): Models {
  return new Map([...(random(2) ? editedModels(random, models) : models)].map(([name, fields]) => {
    const others = [...fields];
    const moved = others.splice(random(others.length), random(2));

    others.splice(random(others.length + 1), 0, ...moved);

    return [name, others];
  }));
}

/** The number of blank lines between each two models that follow each other. */
export function blankLinesBetweenModels(source: string): number[] {
  const models = modelBlocks(source.split('\n'));

  return models.slice(1).map(({ start }, index) => start - (models[index]?.end ?? 0));
}
