import type { Entity } from '../../transaction/@types/EntityTypes.ts';

const IDENTITY_FIELDS = ['id', 'revision'];

/** A field that is absent counts as one that is null. */
function isSameValue(first: Entity, second: Entity, field: string): boolean {
  const [firstFields, secondFields] = [new Map(Object.entries(first)), new Map(Object.entries(second))];

  return Bun.deepEquals(firstFields.get(field) ?? null, secondFields.get(field) ?? null);
}

function changedFields(first: Entity, second: Entity): string[] {
  const fields = new Set([...Object.keys(first), ...Object.keys(second)]);

  return [...fields].filter((field) => !IDENTITY_FIELDS.includes(field) && !isSameValue(first, second, field));
}

/** A field that `from` lacks is gone from `to` as well. */
function copyField(from: Entity, to: Entity, field: string): void {
  if (!Object.hasOwn(from, field)) Reflect.deleteProperty(to, field);
  Object.assign(to, structuredClone(Object.fromEntries(Object.entries(from).filter(([name]) => name === field))));
}

/** Compares and copies entities field by field, whatever their kind. */
export const EntityFieldUtil = { isSameValue, changedFields, copyField } as const;
