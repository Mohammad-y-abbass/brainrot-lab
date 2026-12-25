import type { z } from 'zod';
import { AppError } from './errors';

export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'body';
    fields[field] ??= issue.message;
  }
  const [field, message] = Object.entries(fields)[0] ?? ['body', 'Invalid request.'];
  throw new AppError('validation', `Check "${field}": ${message}`, fields);
}

/**
 * Validates a partial update. Zod fills in defaults for missing keys even on
 * partial schemas, which would reset fields the caller never mentioned, so
 * only the keys that were actually sent are kept.
 */
export function parsePatch<S extends z.ZodObject>(schema: S, value: unknown): Partial<z.output<S>> {
  const parsed = parse(schema.partial(), value) as Record<string, unknown>;
  const sent = new Set(Object.keys((value ?? {}) as object));
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => sent.has(key))) as Partial<
    z.output<S>
  >;
}
