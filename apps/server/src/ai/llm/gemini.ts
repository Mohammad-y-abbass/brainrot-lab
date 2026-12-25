import { z } from 'zod';
import { endpointOf } from '../catalog';
import { GENERATION_TIMEOUT_MS, HttpClient } from '../http/client';
import type { Connection } from '../types';
import { type ChatReply, type ChatRequest, type ChatWire, sendAdapting, without } from './wire';

const responseSchema = z.object({
  candidates: z
    .array(
      z.object({
        finishReason: z.string().nullish(),
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional(), thought: z.boolean().optional() }))
              .optional(),
          })
          .nullish(),
      }),
    )
    .optional(),
});

const modelsSchema = z.object({
  models: z
    .array(
      z.object({
        name: z.string(),
        displayName: z.string().optional(),
        supportedGenerationMethods: z.array(z.string()).optional(),
      }),
    )
    .default([]),
});

const REFUSALS = new Set(['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII']);

export function geminiWire(connection: Connection): ChatWire {
  const http = new HttpClient({
    connection,
    baseUrl: endpointOf('llm', connection),
    authorize: (apiKey) => ({ 'x-goog-api-key': apiKey }),
  });

  return {
    name: connection.name,
    jsonModes: ['schema', 'object', 'prompt'],

    async chat(request, options) {
      const path = `/models/${encodeURIComponent(request.model)}:generateContent`;
      const { candidates } = await sendAdapting(
        generationConfig(request),
        (config) =>
          http.json(path, responseSchema, {
            method: 'POST',
            json: {
              systemInstruction: { parts: [{ text: request.system }] },
              contents: request.messages.map(({ role, content }) => ({
                role: role === 'assistant' ? 'model' : 'user',
                parts: [{ text: content }],
              })),
              generationConfig: config,
            },
            timeoutMs: GENERATION_TIMEOUT_MS,
            ...options,
          }),
        (config, complaint) =>
          'temperature' in config && /temperature/i.test(complaint)
            ? without(config, 'temperature')
            : null,
      );
      return toReply(candidates?.[0]);
    },

    async listModels(options) {
      const { models } = await http.json('/models?pageSize=1000', modelsSchema, options);
      return models
        .filter((model) => model.supportedGenerationMethods?.includes('generateContent') ?? true)
        .map(({ name, displayName }) => {
          const id = name.replace(/^models\//, '');
          return { id, name: displayName || id };
        });
    },
  };
}

function generationConfig(request: ChatRequest): Record<string, unknown> {
  const { temperature, maxTokens, output } = request;
  const format = output &&
    output.mode !== 'prompt' && {
      mimeType: 'APPLICATION_JSON',
      ...(output.mode === 'schema' ? { schema: output.schema.portable } : {}),
    };
  return {
    ...(temperature === undefined ? {} : { temperature }),
    ...(maxTokens ? { maxOutputTokens: maxTokens } : {}),
    ...(format ? { responseFormat: { text: format } } : {}),
  };
}

type Candidate = NonNullable<z.infer<typeof responseSchema>['candidates']>[number];

/** A blocked prompt comes back without any candidate. */
function toReply(candidate: Candidate | undefined): ChatReply {
  if (!candidate) return { text: '', finish: 'refused' };
  const parts = candidate.content?.parts ?? [];
  const text = parts.map((part) => (part.thought ? '' : (part.text ?? ''))).join('');
  const reason = candidate.finishReason ?? '';
  if (REFUSALS.has(reason)) return { text, finish: 'refused' };
  return { text, finish: reason === 'MAX_TOKENS' ? 'truncated' : 'done' };
}
