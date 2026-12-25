import { setTimeout as sleep } from 'node:timers/promises';
import type { z } from 'zod';
import { AppError } from '../../lib/errors';
import type { CallOptions, Connection } from '../types';
import { isRetryable, type ProviderHttpError, toHttpError } from './errors';

const MEGABYTE = 1024 ** 2;
const MAX_JSON_BYTES = 16 * MEGABYTE;
const MAX_AUDIO_BYTES = 100 * MEGABYTE;
const MAX_ERROR_BYTES = 64 * 1024;

const DEFAULT_TIMEOUT_MS = 30_000;
/** Generation is slow. Node's fetch itself gives up after 300 seconds without an answer. */
export const GENERATION_TIMEOUT_MS = 290_000;

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 500;
/** A provider that asks for a longer pause gets reported instead of waited for. */
const MAX_DELAY_MS = 20_000;

export interface HttpRequest extends CallOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  /** Sent as JSON. */
  json?: unknown;
  form?: FormData;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface HttpClientOptions {
  connection: Connection;
  baseUrl: string;
  /** Headers that carry the key. */
  authorize: (apiKey: string) => Record<string, string>;
  headers?: Record<string, string>;
}

export const bearer = (apiKey: string) => ({ Authorization: `Bearer ${apiKey}` });

/** Talks to one configured provider: timeouts, retries, size limits and readable errors. */
export class HttpClient {
  constructor(private readonly options: HttpClientOptions) {}

  get name(): string {
    return this.options.connection.name;
  }

  get baseUrl(): string {
    return this.options.baseUrl;
  }

  async json<T>(path: string, schema: z.ZodType<T>, request: HttpRequest = {}): Promise<T> {
    const body = await this.send(path, request, MAX_JSON_BYTES);
    let value: unknown;
    try {
      value = JSON.parse(new TextDecoder().decode(body));
    } catch {
      throw this.unexpectedReply();
    }
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw this.unexpectedReply(parsed.error);
    return parsed.data;
  }

  bytes(path: string, request: HttpRequest = {}): Promise<Uint8Array> {
    return this.send(path, request, MAX_AUDIO_BYTES);
  }

  private async send(path: string, request: HttpRequest, maxBytes: number): Promise<Uint8Array> {
    const headers = this.headers(request);
    for (let attempt = 1; ; attempt++) {
      request.signal?.throwIfAborted();
      const outcome = await this.attempt(path, request, headers, maxBytes);
      if (outcome.ok) return outcome.body;
      const delay = outcome.retryAfterMs ?? backoff(attempt);
      if (attempt >= MAX_ATTEMPTS || delay > MAX_DELAY_MS || !isRetryable(outcome.error)) {
        throw outcome.error;
      }
      await pause(delay, request.signal);
    }
  }

  private async attempt(
    path: string,
    request: HttpRequest,
    headers: Record<string, string>,
    maxBytes: number,
  ): Promise<Outcome> {
    const url = this.options.baseUrl + path;
    const timeout = AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;
    try {
      const response = await fetch(url, {
        method: request.method ?? 'GET',
        headers,
        body: request.form ?? (request.json === undefined ? null : JSON.stringify(request.json)),
        signal,
        // Following a redirect would hand custom key headers to another host.
        redirect: 'manual',
      });
      if (response.ok) return { ok: true, body: await this.read(response, maxBytes) };
      const error = toHttpError({
        connection: this.name,
        url,
        status: response.status,
        body: await readStart(response, MAX_ERROR_BYTES),
        apiKey: this.options.connection.apiKey,
      });
      return { ok: false, error, retryAfterMs: retryAfter(response) };
    } catch (error) {
      request.signal?.throwIfAborted();
      if (error instanceof AppError) throw error;
      throw timeout.aborted ? this.tookTooLong() : this.unreachable(error);
    }
  }

  private headers(request: HttpRequest): Record<string, string> {
    const { connection, authorize, headers } = this.options;
    const { apiKey, name } = connection;
    // Fetch quotes an invalid header value in its error, which would expose the key.
    if (!/^[\x21-\x7e]+$/.test(apiKey)) {
      throw new AppError(
        'not_configured',
        `The API key for ${name} contains characters that keys never have. Enter it again.`,
      );
    }
    return {
      ...(request.json === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
      ...request.headers,
      ...authorize(apiKey),
    };
  }

  private async read(response: Response, maxBytes: number): Promise<Uint8Array> {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body ?? []) {
      size += chunk.byteLength;
      if (size > maxBytes) {
        throw new AppError('provider', `${this.name} sent more data than expected.`);
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  private unexpectedReply(cause?: Error): AppError {
    return new AppError(
      'provider',
      `${this.name} sent a reply that Brainrot Lab doesn't understand. Try again later.`,
      undefined,
      { cause },
    );
  }

  private tookTooLong(): AppError {
    return new AppError('provider', `${this.name} took too long to answer. Try again.`);
  }

  private unreachable(cause: unknown): AppError {
    const { host } = new URL(this.options.baseUrl);
    const message = `${this.name} isn't reachable at ${host}. Check the internet connection.`;
    return new AppError('provider', message, undefined, { cause });
  }
}

type Outcome =
  | { ok: true; body: Uint8Array }
  | { ok: false; error: ProviderHttpError; retryAfterMs: number | null };

function backoff(attempt: number): number {
  return BASE_DELAY_MS * 2 ** (attempt - 1) * (1 + Math.random() / 2);
}

function retryAfter(response: Response): number | null {
  const header = response.headers.get('retry-after');
  if (!header) return null;
  const seconds = Number(header);
  const ms = Number.isNaN(seconds) ? Date.parse(header) - Date.now() : seconds * 1000;
  return Number.isNaN(ms) ? null : Math.max(0, ms);
}

async function pause(ms: number, signal?: AbortSignal): Promise<void> {
  try {
    await sleep(ms, undefined, { signal });
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  }
}

async function readStart(response: Response, maxBytes: number): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    chunks.push(chunk);
    size += chunk.byteLength;
    if (size >= maxBytes) break;
  }
  return Buffer.concat(chunks).toString('utf8');
}
