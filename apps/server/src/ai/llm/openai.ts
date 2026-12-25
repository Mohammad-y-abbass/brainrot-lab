import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { endpointOf } from '../catalog';
import { bearer, GENERATION_TIMEOUT_MS, HttpClient } from '../http/client';
import type { Connection } from '../types';
import { type ChatReply, type ChatRequest, type ChatWire, sendAdapting, without } from './wire';

type TokenLimit = 'max_tokens' | 'max_completion_tokens';

const NOT_A_CHAT_MODEL =
  /embed|whisper|transcri|realtime|image|dall-e|moderation|rerank|\b(tts|audio|ocr|sora)\b/i;

const completionSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({
          content: z.string().nullish(),
          refusal: z.string().nullish(),
        }),
      }),
    )
    .min(1),
});

const modelListSchema = z.object({
  data: z.array(z.object({ id: z.string(), name: z.string().nullish() })).nullable(),
});

/** OpenAI's chat completions format, which OpenRouter shares. */
export function openAiWire(connection: Connection): ChatWire {
  const http = new HttpClient({
    connection,
    baseUrl: endpointOf('llm', connection),
    authorize: bearer,
  });
  // The other spelling is tried if this one is rejected.
  const tokenLimit: TokenLimit =
    connection.type === 'openai' ? 'max_completion_tokens' : 'max_tokens';

  return {
    name: connection.name,
    jsonModes: ['schema', 'object', 'prompt'],

    async chat(request, options) {
      const rejectedLimits = new Set<string>();
      const completion = await sendAdapting(
        toBody(request, tokenLimit),
        (json) =>
          http.json('/chat/completions', completionSchema, {
            method: 'POST',
            json,
            timeoutMs: GENERATION_TIMEOUT_MS,
            ...options,
          }),
        (body, complaint) => adapt(body, complaint, rejectedLimits),
      );
      return toReply(connection.name, completion);
    },

    async listModels(options) {
      const { data } = await http.json('/models', modelListSchema, options);
      return (data ?? [])
        .filter(({ id }) => !NOT_A_CHAT_MODEL.test(id))
        .map(({ id, name }) => ({ id, name: name || id }))
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    },
  };
}

function toBody(request: ChatRequest, tokenLimit: TokenLimit): Record<string, unknown> {
  const { model, system, messages, temperature, maxTokens, output } = request;
  return {
    model,
    messages: [{ role: 'system', content: system }, ...messages],
    ...(temperature === undefined ? {} : { temperature }),
    ...(maxTokens ? { [tokenLimit]: maxTokens } : {}),
    ...responseFormat(output),
  };
}

function responseFormat(output: ChatRequest['output']): Record<string, unknown> {
  if (!output || output.mode === 'prompt') return {};
  if (output.mode === 'object') return { response_format: { type: 'json_object' } };
  const { name, portable: schema, strict } = output.schema;
  return { response_format: { type: 'json_schema', json_schema: { name, strict, schema } } };
}

function adapt(
  body: Record<string, unknown>,
  complaint: string,
  rejectedLimits: Set<string>,
): Record<string, unknown> | null {
  if ('temperature' in body && /temperature/i.test(complaint)) return without(body, 'temperature');
  const limit = (['max_tokens', 'max_completion_tokens'] as const).find((key) => key in body);
  if (!limit || !/max_(completion_)?tokens/i.test(complaint)) return null;
  rejectedLimits.add(limit);
  const other = limit === 'max_tokens' ? 'max_completion_tokens' : 'max_tokens';
  const rest = without(body, limit);
  return rejectedLimits.has(other) ? rest : { ...rest, [other]: body[limit] };
}

function toReply(name: string, { choices }: z.infer<typeof completionSchema>): ChatReply {
  const choice = choices[0];
  if (!choice) throw new AppError('provider', `${name} sent an empty reply. Try again.`);
  const { content, refusal } = choice.message;
  const text = content ?? '';
  if (refusal || choice.finish_reason === 'content_filter') return { text, finish: 'refused' };
  return { text, finish: choice.finish_reason === 'length' ? 'truncated' : 'done' };
}
