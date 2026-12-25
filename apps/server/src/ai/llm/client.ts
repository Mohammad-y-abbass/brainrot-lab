import { z } from 'zod';
import { AppError } from '../../lib/errors';
import type { CallOptions, GenerateObjectInput, LlmClient } from '../types';
import { extractJson, stripThinking } from './json';
import { type OutputSchema, toOutputSchema } from './schema';
import {
  type ChatMessage,
  type ChatReply,
  type ChatRequest,
  type ChatWire,
  isInvalidRequest,
  type JsonMode,
} from './wire';

/** Reasoning counts towards the token limit, so callers' limits get this much on top. */
const REASONING_TOKENS = 8000;
const MAX_QUOTED_REPLY = 20_000;
const MAX_PROBLEMS = 1500;

type Parsed<T> = { ok: true; value: T } | { ok: false; problems: string };

export function createLlmClient(wire: ChatWire, defaultModel: string | null): LlmClient {
  const requireModel = (model = defaultModel): string => {
    if (model) return model;
    throw new AppError('not_configured', `Choose a model for ${wire.name} in Settings.`);
  };

  return {
    async generateObject<T>(input: GenerateObjectInput<T>, options?: CallOptions): Promise<T> {
      const schema = toOutputSchema(input.schemaName, input.schema);
      const request: ChatRequest = {
        model: requireModel(input.model),
        system: `${input.system}\n\n${formatInstructions(schema)}`,
        messages: [{ role: 'user', content: input.prompt }],
        temperature: input.temperature,
        maxTokens: input.maxTokens && input.maxTokens + REASONING_TOKENS,
      };
      const { reply, mode } = await chatAsJson(wire, request, schema, options);
      const first = readReply(wire.name, reply, input.schema);
      if (first.ok) return first.value;

      const repair: ChatRequest = {
        ...request,
        messages: [...request.messages, ...repairMessages(reply, first.problems)],
        output: { mode, schema },
      };
      const second = readReply(wire.name, await wire.chat(repair, options), input.schema);
      if (second.ok) return second.value;
      throw new AppError(
        'provider',
        `${request.model} on ${wire.name} didn't give a usable answer. Try again, or choose a more capable model.`,
      );
    },

    listModels: (options) => wire.listModels(options),

    async test(options) {
      if (!defaultModel) {
        const models = await wire.listModels(options);
        return models.length > 0
          ? 'Connected. Now choose a model.'
          : 'Connected, but this key has no models to use.';
      }
      const messages: ChatMessage[] = [{ role: 'user', content: 'Reply with the word OK.' }];
      await wire.chat({ model: defaultModel, system: 'You are a test.', messages }, options);
      return `Connected. ${defaultModel} replied.`;
    },
  };
}

/** Steps down to a weaker JSON mode each time the model or server rejects the current one. */
async function chatAsJson(
  wire: ChatWire,
  request: ChatRequest,
  schema: OutputSchema,
  options?: CallOptions,
): Promise<{ reply: ChatReply; mode: JsonMode }> {
  for (const mode of wire.jsonModes) {
    try {
      return { reply: await wire.chat({ ...request, output: { mode, schema } }, options), mode };
    } catch (error) {
      const isLast = mode === wire.jsonModes.at(-1);
      if (isLast || !isInvalidRequest(error) || !blamesFormat(error.detail)) throw error;
    }
  }
  throw new Error('A chat format needs at least one JSON mode.');
}

function blamesFormat(detail: string): boolean {
  return /response.?format|output.?(config|format)|json|schema|structured|grammar/i.test(detail);
}

function formatInstructions({ full }: OutputSchema): string {
  return `Reply with one JSON value and nothing else: no explanation, no code fences. It must match this JSON Schema:\n${JSON.stringify(full)}`;
}

function readReply<T>(name: string, reply: ChatReply, schema: z.ZodType<T>): Parsed<T> {
  if (reply.finish === 'refused') {
    throw new AppError('provider', `${name} declined this request. Try wording it differently.`);
  }
  if (reply.finish === 'invalid') return { ok: false, problems: '' };
  const json = extractJson(reply.text);
  const result = schema.safeParse(json);
  if (result.success) return { ok: true, value: result.data };
  if (reply.finish === 'truncated') {
    throw new AppError(
      'provider',
      `${name} ran out of room before finishing. Ask for something shorter, or choose another model.`,
    );
  }
  const problems =
    json === undefined
      ? 'The reply was not valid JSON.'
      : z.prettifyError(result.error).slice(0, MAX_PROBLEMS);
  return { ok: false, problems };
}

/** Empty when there is nothing to correct, which repeats the original request. */
function repairMessages(reply: ChatReply, problems: string): ChatMessage[] {
  const answer = stripThinking(reply.text).slice(0, MAX_QUOTED_REPLY);
  if (!answer || !problems) return [];
  return [
    { role: 'assistant', content: answer },
    {
      role: 'user',
      content: `That reply can't be used:\n${problems}\n\nSend the complete corrected JSON and nothing else.`,
    },
  ];
}
