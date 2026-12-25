import type { ApiErrorBody } from '@brainrot-lab/shared';

export type ErrorCode = ApiErrorBody['error']['code'];

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400,
  validation: 422,
  unauthorized: 401,
  not_found: 404,
  conflict: 409,
  provider: 502,
  not_configured: 409,
  rate_limited: 429,
  internal: 500,
};

/** An expected failure. The message is shown to the user, so it must never contain secrets. */
export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'AppError';
    this.status = STATUS[code];
  }
}

export const notFound = (what: string) => new AppError('not_found', `${what} not found.`);

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
