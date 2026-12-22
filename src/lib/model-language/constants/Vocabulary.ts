export const VOCABULARY = {
  keywords:            new Set(['interface', 'type', 'enum', 'extends', 'export', 'readonly']),
  declarationKeywords: new Set(['interface', 'type', 'enum']),
  primitives:          new Set(['string', 'number', 'boolean', 'null', 'undefined', 'unknown', 'any', 'never', 'object', 'bigint', 'Date']),
  containers:          new Set(['Array', 'Record', 'Map', 'Set', 'Partial', 'Pick', 'Omit']),
} as const;
