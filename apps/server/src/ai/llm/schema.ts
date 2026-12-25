import { z } from 'zod';

type JsonSchema = Record<string, unknown>;

/**
 * Keywords every provider's constrained decoding accepts. Limits such as maxLength are
 * rejected by some, so they are only described in the prompt and checked by zod.
 */
const PORTABLE_KEYWORDS = new Set([
  'type',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'enum',
  'const',
  'anyOf',
  'allOf',
  '$ref',
  '$defs',
  'description',
]);

/** Keywords whose value maps names to schemas, so the names must be kept as they are. */
const SCHEMA_MAPS = new Set(['properties', '$defs']);

export interface OutputSchema {
  name: string;
  /** Complete schema, for the prompt. */
  full: JsonSchema;
  /** Reduced schema, for constrained decoding. */
  portable: JsonSchema;
  /** Every object is closed and lists all its keys, as OpenAI's strict mode demands. */
  strict: boolean;
}

export function toOutputSchema(name: string, schema: z.ZodType): OutputSchema {
  const { $schema: _, ...full } = z.toJSONSchema(schema, { unrepresentable: 'any' });
  const portable = toPortable(full);
  return { name, full, portable, strict: isStrict(portable) };
}

function toPortable(schema: JsonSchema): JsonSchema {
  const result: JsonSchema = {};
  for (const [keyword, value] of Object.entries(schema)) {
    const name = keyword === 'oneOf' ? 'anyOf' : keyword;
    if (!PORTABLE_KEYWORDS.has(name)) continue;
    if (SCHEMA_MAPS.has(name)) {
      const entries = Object.entries(value as Record<string, JsonSchema>);
      result[name] = Object.fromEntries(entries.map(([key, child]) => [key, toPortable(child)]));
    } else if (name === 'anyOf' || name === 'allOf') {
      result[name] = (value as JsonSchema[]).map(toPortable);
    } else {
      result[name] = isSchema(value) ? toPortable(value) : value;
    }
  }
  return result;
}

function isStrict(schema: JsonSchema): boolean {
  if ('allOf' in schema) return false;
  if (schema.type === 'object') {
    const keys = Object.keys((schema.properties as JsonSchema | undefined) ?? {});
    const required = new Set((schema.required as string[] | undefined) ?? []);
    if (schema.additionalProperties !== false || keys.some((key) => !required.has(key))) {
      return false;
    }
  }
  return childrenOf(schema).every(isStrict);
}

function childrenOf(schema: JsonSchema): JsonSchema[] {
  const maps = [...SCHEMA_MAPS].flatMap((key) => Object.values((schema[key] as object) ?? {}));
  const list = (schema.anyOf as JsonSchema[] | undefined) ?? [];
  return [...maps, ...list, ...(isSchema(schema.items) ? [schema.items] : [])];
}

function isSchema(value: unknown): value is JsonSchema {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
