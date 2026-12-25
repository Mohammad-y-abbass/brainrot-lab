import type { ModelInfo } from '@brainrot-lab/shared';
import { ProviderHttpError } from '../http/errors';
import type { CallOptions } from '../types';
import type { OutputSchema } from './schema';

/** How the reply is forced to be JSON, from strongest to weakest. */
export type JsonMode = 'schema' | 'object' | 'prompt';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  model: string;
  system: string;
  messages: ChatMessage[];
  /** Absent for plain text. */
  output?: { mode: JsonMode; schema: OutputSchema };
  temperature?: number;
  maxTokens?: number;
}

export interface ChatReply {
  text: string;
  /** `invalid`: the provider itself gave up on matching the schema. */
  finish: 'done' | 'truncated' | 'refused' | 'invalid';
}

/** One vendor's chat format. */
export interface ChatWire {
  /** Shown in error messages. */
  name: string;
  /** Modes the API knows, in the order to try them. */
  jsonModes: JsonMode[];
  chat(request: ChatRequest, options?: CallOptions): Promise<ChatReply>;
  listModels(options?: CallOptions): Promise<ModelInfo[]>;
}

type Body = Record<string, unknown>;

const MAX_ADAPTATIONS = 4;

/**
 * Models differ in which optional parameters they accept, and no API lists them reliably.
 * Sends the request, and lets `adapt` change the body when the error names a parameter.
 */
export async function sendAdapting<T>(
  body: Body,
  send: (body: Body) => Promise<T>,
  adapt: (body: Body, complaint: string) => Body | null,
): Promise<T> {
  let current = body;
  for (let round = 0; ; round++) {
    try {
      return await send(current);
    } catch (error) {
      const next =
        round < MAX_ADAPTATIONS && isInvalidRequest(error) ? adapt(current, error.detail) : null;
      if (!next) throw error;
      current = next;
    }
  }
}

export function isInvalidRequest(error: unknown): error is ProviderHttpError {
  return error instanceof ProviderHttpError && [400, 422].includes(error.httpStatus);
}

export function without(body: Body, key: string): Body {
  const { [key]: _, ...rest } = body;
  return rest;
}
