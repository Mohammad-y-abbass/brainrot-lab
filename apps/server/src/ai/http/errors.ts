import { AppError, type ErrorCode } from '../../lib/errors';

const MAX_DETAIL_LENGTH = 300;

const BAD_KEY =
  /api[ _-]?key (is )?(not valid|invalid|expired)|(invalid|incorrect|expired) api[ _-]?key/i;
const OUT_OF_CREDIT =
  /insufficient[ _](quota|balance|credit|funds)|exceeded your current quota|credit balance|out of credits?/i;

/** A non-2xx answer. `detail` is the provider's own explanation, with the key removed. */
export class ProviderHttpError extends AppError {
  constructor(
    code: ErrorCode,
    message: string,
    readonly httpStatus: number,
    readonly detail: string,
  ) {
    super(code, message);
  }
}

export interface FailedResponse {
  connection: string;
  url: string;
  status: number;
  body: string;
  apiKey: string | null;
}

export function toHttpError({ connection, url, status, body, apiKey }: FailedResponse) {
  const detail = redact(explain(body), apiKey);
  const [code, message] = describe(connection, url, status, detail);
  return new ProviderHttpError(code, message, status, detail);
}

function describe(name: string, url: string, status: number, detail: string): [ErrorCode, string] {
  const because = detail ? `: ${detail}` : '.';
  // The provider's own text is left out here: some of them echo part of the key.
  if (status === 401 || (status < 404 && BAD_KEY.test(detail))) {
    return ['provider', `${name} rejected the API key. Check it in Settings.`];
  }
  if (status === 429 && OUT_OF_CREDIT.test(detail)) {
    return ['rate_limited', `${name} says the quota for this key is used up${because}`];
  }
  if (status === 402 || (status < 500 && OUT_OF_CREDIT.test(detail))) {
    return ['provider', `${name} says this account is out of credit${because}`];
  }
  if (status === 403) return ['provider', `${name} refused access${because}`];
  if (status === 404 && !detail) {
    return ['provider', `${name} has nothing at ${url}. Check the address in Settings.`];
  }
  if (status === 429) {
    return ['rate_limited', `${name} is limiting requests. Wait a moment and try again.`];
  }
  if (status >= 300 && status < 400) {
    return ['provider', `${name} redirects to another address. Enter the final one in Settings.`];
  }
  if (status >= 500) return ['provider', `${name} had a problem (${status})${because}`];
  return ['provider', `${name} couldn't process the request (${status})${because}`];
}

/** Whether waiting can help. An empty account answers 429 too, but stays empty. */
export function isRetryable(error: ProviderHttpError): boolean {
  if (OUT_OF_CREDIT.test(error.detail)) return false;
  return [408, 429, 500, 502, 503, 504, 529].includes(error.httpStatus);
}

function redact(text: string, secret: string | null): string {
  return secret ? text.replaceAll(secret, '•••') : text;
}

function explain(body: string): string {
  let text = body;
  try {
    text = findMessage(JSON.parse(body)) ?? '';
  } catch {
    if (/^\s*</.test(body)) return '';
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_DETAIL_LENGTH);
}

/** Error bodies differ per provider: `{error: {message}}`, `{detail: [{msg}]}`, `{message}`. */
function findMessage(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return findMessage(value[0]);
  if (typeof value !== 'object' || value === null) return null;
  const fields = value as Record<string, unknown>;
  for (const key of ['error', 'message', 'msg', 'detail', 'reason']) {
    const message = findMessage(fields[key]);
    if (message) return message;
  }
  return null;
}
