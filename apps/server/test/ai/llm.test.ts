import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { aiRegistry } from '../../src/ai';
import { extractJson } from '../../src/ai/llm/json';
import { toOutputSchema } from '../../src/ai/llm/schema';
import type { Connection } from '../../src/ai/types';
import { KEY, type MockReply, mockServer } from './mock-server';

const schema = z.object({ title: z.string().min(1).max(20), lines: z.array(z.string()).min(1) });
const good = { title: 'Hi', lines: ['one'] };

const llm = (type: string, baseUrl: string, model: string | null = 'test-model') =>
  aiRegistry.llm({ type, name: 'Acme', baseUrl, apiKey: KEY, model } satisfies Connection);

const generate = (client: ReturnType<typeof llm>, extra = {}) =>
  client.generateObject({
    system: 'Be funny.',
    prompt: 'Write.',
    schema,
    schemaName: 'script',
    ...extra,
  });

const chat = (content: string, extra = {}): MockReply => ({
  body: { choices: [{ finish_reason: 'stop', message: { content }, ...extra }] },
});
const invalid = (message: string): MockReply => ({ status: 400, body: { error: { message } } });

const CHAT = 'POST /v1/chat/completions';

describe('OpenAI format', () => {
  it('asks for strict structured output', async () => {
    const { url, requests } = await mockServer({ [CHAT]: chat(JSON.stringify(good)) });
    const result = await generate(llm('openai', `${url}/v1`), { temperature: 0.7, maxTokens: 500 });
    expect(result).toEqual(good);
    expect(requests[0]?.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(requests[0]?.json()).toMatchObject({
      model: 'test-model',
      temperature: 0.7,
      max_completion_tokens: 8500,
      messages: [{ role: 'system' }, { role: 'user', content: 'Write.' }],
      response_format: { type: 'json_schema', json_schema: { name: 'script', strict: true } },
    });
  });

  it('steps down from json_schema to json_object to the prompt alone', async () => {
    const { url, requests } = await mockServer({
      [CHAT]: (request) => {
        const format = request.json().response_format as { type: string } | undefined;
        return format
          ? invalid(`'response_format.type' ${format.type} is not supported`)
          : chat(`<think>{"no": 1}</think>Sure!\n\`\`\`json\n${JSON.stringify(good)}\n\`\`\``);
      },
    });
    await expect(generate(llm('openrouter', `${url}/v1`))).resolves.toEqual(good);
    const formats = requests.map((request) => request.json().response_format);
    expect(formats).toMatchObject([{ type: 'json_schema' }, { type: 'json_object' }, undefined]);
  });

  it('drops or renames parameters the model rejects', async () => {
    const { url, requests } = await mockServer({
      [CHAT]: (request) => {
        const body = request.json();
        if ('temperature' in body) return invalid("Unsupported value: 'temperature'");
        if ('max_tokens' in body) return invalid("Use 'max_completion_tokens', not 'max_tokens'.");
        if ('max_completion_tokens' in body) return invalid('max_completion_tokens is too large');
        return chat(JSON.stringify(good));
      },
    });
    const client = llm('openrouter', `${url}/v1`);
    await expect(generate(client, { temperature: 1, maxTokens: 9 })).resolves.toEqual(good);
    expect(requests).toHaveLength(4);
  });

  it('sends the problems back once', async () => {
    const { url, requests } = await mockServer({
      [CHAT]: (_, count) => chat(count === 1 ? '{"title":"Hi","lines":[]}' : JSON.stringify(good)),
    });
    await expect(generate(llm('openrouter', `${url}/v1`))).resolves.toEqual(good);
    const messages = requests[1]?.json().messages as { role: string; content: string }[];
    expect(messages.map(({ role }) => role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(messages[3]?.content).toContain('lines');
  });

  it('fails after one repair', async () => {
    const { url, requests } = await mockServer({ [CHAT]: chat('I would rather not.') });
    await expect(generate(llm('openrouter', `${url}/v1`))).rejects.toThrow(/usable answer/);
    expect(requests).toHaveLength(2);
  });

  it('reports refusals and cut-off replies without repairing them', async () => {
    const refusal = { message: { content: null, refusal: 'No.' } };
    const { url, requests } = await mockServer({
      'POST /refused/chat/completions': chat('', refusal),
      'POST /cut/chat/completions': chat('{"title":', { finish_reason: 'length' }),
    });
    await expect(generate(llm('openai', `${url}/refused`))).rejects.toThrow(/declined/);
    await expect(generate(llm('openai', `${url}/cut`))).rejects.toThrow(/ran out of room/);
    expect(requests).toHaveLength(2);
  });

  it('lists chat models only', async () => {
    const data = ['gpt-6', 'whisper-1', 'gpt-4o-mini-tts', 'text-embedding-3', 'gpt-5'];
    const { url } = await mockServer({
      'GET /v1/models': { body: { data: data.map((id) => ({ id })) } },
    });
    const models = await llm('openai', `${url}/v1`).listModels();
    expect(models.map(({ id }) => id)).toEqual(['gpt-5', 'gpt-6']);
  });

  it('needs a model to generate, but can test the connection without one', async () => {
    const { url } = await mockServer({ 'GET /v1/models': { body: { data: null } } });
    const client = llm('openrouter', `${url}/v1`, null);
    await expect(generate(client)).rejects.toMatchObject({ code: 'not_configured' });
    await expect(client.test()).resolves.toMatch(/no models to use/);
  });

  it('tests the model with a real reply', async () => {
    const { url } = await mockServer({ [CHAT]: chat('OK') });
    await expect(llm('openrouter', `${url}/v1`).test()).resolves.toBe(
      'Connected. test-model replied.',
    );
  });
});

describe('Anthropic format', () => {
  const MESSAGES = 'POST /v1/messages';
  const message = (text: string, stop_reason = 'end_turn'): MockReply => ({
    body: { stop_reason, content: [{ type: 'thinking' }, { type: 'text', text }] },
  });

  it('sends the documented request and reads the text', async () => {
    const { url, requests } = await mockServer({ [MESSAGES]: message(JSON.stringify(good)) });
    await expect(generate(llm('anthropic', url), { temperature: 1 })).resolves.toEqual(good);
    const [request] = requests;
    expect(request?.headers).toMatchObject({
      'x-api-key': KEY,
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    });
    const body = request?.json();
    expect(body).toMatchObject({
      max_tokens: 16000,
      output_config: { format: { type: 'json_schema', schema: { type: 'object' } } },
      messages: [{ role: 'user', content: 'Write.' }],
    });
    expect(body).not.toHaveProperty('temperature');
    expect(JSON.stringify(body?.output_config)).not.toContain('minLength');
  });

  it('retries without what an older model rejects', async () => {
    const { url, requests } = await mockServer({
      [MESSAGES]: (request) => {
        const body = request.json();
        if ('fallbacks' in body) return invalid('fallbacks: not supported for this model');
        if ('output_config' in body) return invalid('output_config.format is not supported');
        return message(JSON.stringify(good));
      },
    });
    await expect(generate(llm('anthropic', url))).resolves.toEqual(good);
    expect(requests.at(-1)?.headers).not.toHaveProperty('anthropic-beta');
  });

  it('repeats the request when the schema could not be enforced', async () => {
    const { url, requests } = await mockServer({
      [MESSAGES]: (_, count) =>
        count === 1 ? message('{"ti', 'schema_enforcement_failed') : message(JSON.stringify(good)),
    });
    await expect(generate(llm('anthropic', url))).resolves.toEqual(good);
    expect(requests[1]?.json().messages).toHaveLength(1);
  });

  it('reports a refusal', async () => {
    const { url } = await mockServer({
      [MESSAGES]: { body: { stop_reason: 'refusal', content: [] } },
    });
    await expect(generate(llm('anthropic', url))).rejects.toThrow(/declined/);
  });

  it('lists models by display name', async () => {
    const body = { data: [{ id: 'claude-x', display_name: 'Claude X' }] };
    const { url } = await mockServer({ 'GET /v1/models': { body } });
    await expect(llm('anthropic', url).listModels()).resolves.toEqual([
      { id: 'claude-x', name: 'Claude X' },
    ]);
  });
});

describe('Gemini format', () => {
  const GENERATE = 'POST /models/test-model:generateContent';
  const candidate = (text: string, finishReason = 'STOP'): MockReply => ({
    body: {
      candidates: [{ finishReason, content: { parts: [{ text: '{}', thought: true }, { text }] } }],
    },
  });

  it('sends the key in a header, never in the address', async () => {
    const { url, requests } = await mockServer({ [GENERATE]: candidate(JSON.stringify(good)) });
    const options = { temperature: 1, maxTokens: 100 };
    await expect(generate(llm('gemini', url), options)).resolves.toEqual(good);
    expect(requests[0]?.headers['x-goog-api-key']).toBe(KEY);
    expect(requests[0]?.path).not.toContain(KEY);
    expect(requests[0]?.json()).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: 'Write.' }] }],
      generationConfig: {
        temperature: 1,
        maxOutputTokens: 8100,
        responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: { type: 'object' } } },
      },
    });
  });

  it('uses the model role when repairing', async () => {
    const { url, requests } = await mockServer({
      [GENERATE]: (_, count) => candidate(count === 1 ? '[]' : JSON.stringify(good)),
    });
    await expect(generate(llm('gemini', url))).resolves.toEqual(good);
    expect(requests[1]?.json().contents).toMatchObject([
      { role: 'user' },
      { role: 'model' },
      { role: 'user' },
    ]);
  });

  it('treats a blocked prompt as declined', async () => {
    const { url } = await mockServer({
      [GENERATE]: { body: { promptFeedback: { blockReason: 'SAFETY' } } },
    });
    await expect(generate(llm('gemini', url))).rejects.toThrow(/declined/);
  });

  it('lists models that can generate', async () => {
    const models = [
      { name: 'models/a', displayName: 'A', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/b', supportedGenerationMethods: ['embedContent'] },
    ];
    const { url } = await mockServer({ 'GET /models': { body: { models } } });
    await expect(llm('gemini', url).listModels()).resolves.toEqual([{ id: 'a', name: 'A' }]);
  });
});

describe('extractJson', () => {
  it.each([
    ['plain', '{"a":1}'],
    ['fenced', 'Here:\n```json\n{"a":1}\n```\nEnjoy!'],
    ['chatty', 'Sure, {"a":1} is it.'],
    ['after thoughts', '<think>maybe {"a":2}</think>\n{"a":1}'],
    ['after thoughts without an opening tag', 'maybe {"a":2}</think>{"a":1}'],
  ])('reads %s JSON', (_, reply) => {
    expect(extractJson(reply)).toEqual({ a: 1 });
  });

  it('keeps tags and fences that are part of the content', () => {
    const value = { a: '<think>x</think> ```js\n1\n```' };
    expect(extractJson(JSON.stringify(value))).toEqual(value);
  });

  it('returns undefined when there is none', () => {
    expect(extractJson('No { luck')).toBeUndefined();
  });
});

describe('toOutputSchema', () => {
  it('drops limits but keeps properties that share their names', () => {
    const { portable, full, strict } = toOutputSchema(
      'x',
      z.object({ minLength: z.string().min(3), pattern: z.enum(['a']).default('a') }),
    );
    expect(strict).toBe(true);
    expect(JSON.stringify(full)).toContain('"minLength":3');
    expect(portable).toEqual({
      type: 'object',
      properties: { minLength: { type: 'string' }, pattern: { type: 'string', enum: ['a'] } },
      required: ['minLength', 'pattern'],
      additionalProperties: false,
    });
  });

  it('is not strict with optional keys at any depth', () => {
    const nested = z.object({ list: z.array(z.object({ a: z.string().optional() })) });
    expect(toOutputSchema('x', nested).strict).toBe(false);
  });
});

it('offers Claude, Gemini, OpenAI and OpenRouter for writing', () => {
  const types = aiRegistry.types.filter(({ kind }) => kind === 'llm').map(({ type }) => type);
  expect(types).toEqual(['anthropic', 'gemini', 'openai', 'openrouter']);
});
