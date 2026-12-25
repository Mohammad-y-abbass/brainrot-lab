import { describe, expect, it } from 'vitest';
import { aiRegistry } from '../../src/ai';
import { KEY, MP3, mockServer, uploadedFile } from './mock-server';

const tts = (type: string, baseUrl: string, model: string | null = null) =>
  aiRegistry.tts({ type, name: 'Acme', baseUrl, apiKey: KEY, model });

const line = { text: 'Hello there.', voiceId: 'v 1', speed: 1.5, emotion: 'angry' } as const;
const sample = {
  name: 'Bob',
  description: 'Deep',
  file: Buffer.from('RIFFdata'),
  filename: 'bob.wav',
  mime: 'audio/wav',
};

describe('Fish Audio', () => {
  it('speaks with emotion and the chosen model', async () => {
    const { url, requests } = await mockServer({ 'POST /v1/tts': { body: MP3 } });
    await expect(tts('fish-audio', url).synthesize(line)).resolves.toEqual({
      data: MP3,
      format: 'mp3',
    });
    expect(requests[0]?.headers).toMatchObject({ authorization: `Bearer ${KEY}`, model: 's3-pro' });
    expect(requests[0]?.json()).toMatchObject({
      text: '[angry] Hello there.',
      reference_id: 'v 1',
      prosody: { speed: 1.5 },
    });
  });

  it.each([
    ['s3-pro', '<whisper>Hello there.</whisper>'],
    ['s2-pro', '[whispering] Hello there.'],
  ])('whispers in the syntax of %s', async (model, text) => {
    const { url, requests } = await mockServer({ 'POST /v1/tts': { body: MP3 } });
    await tts('fish-audio', url, model).synthesize({ ...line, emotion: 'whisper' });
    expect(requests[0]?.json().text).toBe(text);
  });

  it('keeps the normal speed on the free models, which refuse any other', async () => {
    const { url, requests } = await mockServer({ 'POST /v1/tts': { body: MP3 } });
    await tts('fish-audio', url, 's3-pro-free').synthesize(line);
    expect(requests[0]?.json()).toMatchObject({ prosody: { speed: 1 } });
  });

  it('lists own voices before popular ones, without repeats', async () => {
    const own = { _id: 'a', title: 'Mine', languages: ['en'], samples: [{ audio: 'http://x/a' }] };
    const { url } = await mockServer({
      'GET /model': ({ path }) => ({
        body: { items: path.includes('self=true') ? [own] : [own, { _id: 'b', title: 'Pop' }] },
      }),
    });
    const voices = await tts('fish-audio', url).listVoices();
    expect(voices.map(({ id, cloned }) => [id, cloned])).toEqual([
      ['a', true],
      ['b', false],
    ]);
    expect(voices[0]).toMatchObject({ language: 'en', previewUrl: 'http://x/a' });
  });

  it('clones, deletes and tests', async () => {
    const { url, requests } = await mockServer({
      'POST /model': { status: 201, body: { _id: 'new', title: 'Bob', state: 'trained' } },
      'DELETE /model/new': { status: 204, body: '' },
      'GET /model': { body: { items: [] } },
    });
    const client = tts('fish-audio', url);
    await expect(client.cloneVoice(sample)).resolves.toMatchObject({ id: 'new', cloned: true });
    const form = await requests[0]?.form();
    expect(form?.get('train_mode')).toBe('fast');
    expect(form?.get('visibility')).toBe('private');
    expect((await uploadedFile(requests[0], 'voices')).name).toBe('bob.wav');
    await client.deleteVoice?.('new');
    await expect(client.test()).resolves.toBe('Connected.');
  });
});

describe('ElevenLabs', () => {
  it('speaks with an audio tag and a speed inside the allowed range', async () => {
    const { url, requests } = await mockServer({ 'POST /v1/text-to-speech/v%201': { body: MP3 } });
    await tts('elevenlabs', url).synthesize(line);
    expect(requests[0]?.headers['xi-api-key']).toBe(KEY);
    expect(requests[0]?.json()).toEqual({
      text: '[angry] Hello there.',
      model_id: 'eleven_v4',
      voice_settings: { speed: 1.2 },
    });
  });

  it('leaves tags out for models that would read them aloud', async () => {
    const { url, requests } = await mockServer({ 'POST /v1/text-to-speech/v%201': { body: MP3 } });
    await tts('elevenlabs', url, 'eleven_multilingual_v2').synthesize(line);
    expect(requests[0]?.json().text).toBe('Hello there.');
  });

  it('follows pages of voices', async () => {
    const { url } = await mockServer({
      'GET /v2/voices': ({ path }) => ({
        body: path.includes('next_page_token=p2')
          ? { voices: [{ voice_id: 'b', name: 'B', category: 'cloned' }], has_more: false }
          : {
              voices: [{ voice_id: 'a', name: 'A', labels: { accent: 'irish', age: 'old' } }],
              has_more: true,
              next_page_token: 'p2',
            },
      }),
    });
    await expect(tts('elevenlabs', url).listVoices()).resolves.toMatchObject([
      { id: 'a', description: 'irish, old', cloned: false },
      { id: 'b', cloned: true },
    ]);
  });

  it('clones, deletes and lists speech models', async () => {
    const { url, requests } = await mockServer({
      'POST /v1/voices/add': { body: { voice_id: 'new' } },
      'DELETE /v1/voices/new': { body: { status: 'ok' } },
      'GET /v1/models': {
        body: [
          { model_id: 'm', name: 'M', can_do_text_to_speech: true },
          { model_id: 'sts', can_do_text_to_speech: false },
        ],
      },
    });
    const client = tts('elevenlabs', url);
    await expect(client.cloneVoice(sample)).resolves.toMatchObject({ id: 'new', name: 'Bob' });
    expect((await uploadedFile(requests[0], 'files')).size).toBe(sample.file.length);
    await client.deleteVoice?.('new');
    await expect(client.listModels?.()).resolves.toEqual([{ id: 'm', name: 'M' }]);
  });
});

describe('catalog', () => {
  it('has a client for every voice service, and all of them can clone', () => {
    const types = aiRegistry.types.filter(({ kind }) => kind === 'tts').map(({ type }) => type);
    expect(types).toEqual(['fish-audio', 'elevenlabs']);
    for (const type of types)
      expect(tts(type, 'http://localhost').cloneVoice).toBeTypeOf('function');
  });
});

it('rejects an empty reply and one that is not audio', async () => {
  const { url } = await mockServer({
    'POST /v1/tts': (_, count) => ({ body: count === 1 ? '' : '{"error":"x"}' }),
  });
  const client = tts('fish-audio', url);
  await expect(client.synthesize(line)).rejects.toThrow(/no audio/);
  await expect(client.synthesize(line)).rejects.toThrow(/MP3, WAV or Ogg/);
});
