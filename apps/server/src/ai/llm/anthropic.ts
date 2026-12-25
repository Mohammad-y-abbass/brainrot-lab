import { z } from 'zod';
import { endpointOf } from '../catalog';
import { GENERATION_TIMEOUT_MS, HttpClient } from '../http/client';
import type { Connection } from '../types';
import { type ChatReply, type ChatRequest, type ChatWire, sendAdapting, without } from './wire';

const API_VERSION = '2026-10-21';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
/** The API requires a limit. Claude's thinking counts towards it. */
const DEFAULT_MAX_TOKENS = 16_000;

const messageSchema = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  stop_reason: z.string().nullish(),
});

const modelsSchema = z.object({
  data: z.array(z.object({ id: z.string(), display_name: z.string().nullish() })),
});

const FINISH: Record<string, ChatReply['finish']> = {
  max_tokens: 'truncated',
  refusal: 'refused',
  schema_enforcement_failed: 'invalid',
};

export function anthropicWire(connection: Connection): ChatWire {
  const http = new HttpClient({
    connection,
    baseUrl: endpointOf('llm', connection),
    authorize: (apiKey) => ({ 'x-api-key': apiKey }),
    headers: { 'anthropic-version': API_VERSION },
  });

  return {
    name: connection.name,
    jsonModes: ['schema', 'prompt'],

    async chat(request, options) {
      const message = await sendAdapting(
        toBody(request),
        (json) =>
          http.json('/v1/messages', messageSchema, {
            method: 'POST',
            json,
            headers: 'fallbacks' in json ? { 'anthropic-beta': FALLBACK_BETA } : {},
            timeoutMs: GENERATION_TIMEOUT_MS,
            ...options,
          }),
        (body, complaint) =>
          'fallbacks' in body && /fallback/i.test(complaint) ? without(body, 'fallbacks') : null,
      );
      return {
        text: message.content.findLast((block) => block.type === 'text')?.text ?? '',
        finish: FINISH[message.stop_reason ?? ''] ?? 'done',
      };
    },

    async listModels(options) {
      const { data } = await http.json('/v1/models?limit=1000', modelsSchema, options);
      return data.map(({ id, display_name }) => ({ id, name: display_name || id }));
    },
  };
}

/** Leaves out the temperature: this API version rejects it for every model. */
function toBody({ model, system, messages, maxTokens, output }: ChatRequest) {
  return {
    model,
    system,
    messages,
    max_tokens: Math.max(maxTokens ?? 0, DEFAULT_MAX_TOKENS),
    // Lets another Claude model answer when a safety filter declines a harmless joke.
    fallbacks: 'default',
    ...(output?.mode === 'schema'
      ? { output_config: { format: { type: 'json_schema', schema: output.schema.portable } } }
      : {}),
  };
}
