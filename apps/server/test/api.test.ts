import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  ApiErrorBody,
  AppSettings,
  Asset,
  BatchResult,
  Character,
  GenerateScriptResult,
  Project,
  ProjectSummary,
  ProviderConfig,
  Render,
  ScriptLine,
} from '@brainrot-lab/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarness, type Harness } from './support/harness';

let h: Harness;
beforeEach(async () => {
  h = await createHarness();
  for (const name of ['Ada', 'Max-2 (old)', 'Kit']) await addCharacter(name, `voice of ${name}`);
  await upload('gameplay.mp4', 'video');
});
afterEach(() => h.close());

const addProvider = async (kind: 'llm' | 'tts', extra: object = {}) =>
  (
    await h.call<ProviderConfig>('POST', '/providers', {
      kind,
      type: `fake-${kind}`,
      name: kind,
      apiKey: 'test-key',
      ...extra,
    })
  ).body;

const uploadAs = async (kind: string, filename: string, content: string) =>
  (await upload(filename, content, `kind=${kind}`)).json<Asset>();

async function addCharacter(name: string, voice: string): Promise<Character> {
  const { id } = await uploadAs('voice-sample', 'voice.mp3', voice);
  return (await h.call<Character>('POST', '/characters', { name, voiceSampleAssetId: id })).body;
}

const cast = async () => (await h.call<Character[]>('GET', '/characters')).body;

const draft = (speaker: string, text: string) => ({
  speaker,
  text,
  emotion: 'happy',
  emphasis: false,
});

async function projectWithLines(texts = ['Hello there', 'Goodbye now']): Promise<Project> {
  const [first, second] = await cast();
  const lines = texts.map((text, index) => ({
    id: `l${index}`,
    characterId: (index % 2 ? second : first)?.id,
    text,
  }));
  return (await h.call<Project>('POST', '/projects', { title: 'Test', lines })).body;
}

const finished = (id: string) =>
  vi.waitFor(async () => {
    const { body } = await h.call<Render>('GET', `/renders/${id}`);
    expect(['completed', 'failed', 'cancelled']).toContain(body.status);
    return body;
  });

describe('projects', () => {
  it('changes only the fields that were sent', async () => {
    const project = await projectWithLines();
    const video = { ...project.video, lineGap: 1 };
    await h.call('PATCH', `/projects/${project.id}`, { video });
    const { body } = await h.call<Project>('PATCH', `/projects/${project.id}`, {
      title: 'Renamed',
    });
    expect(body).toMatchObject({ title: 'Renamed', video: { lineGap: 1 }, lines: project.lines });
  });

  it("starts with the user's defaults", async () => {
    const { body: settings } = await h.call<AppSettings>('GET', '/settings');
    await h.call('PATCH', '/settings', {
      language: 'Spanish',
      video: { ...settings.video, format: 'wide' },
    });
    const { body } = await h.call<Project>('POST', '/projects', { title: 'Mine' });
    expect(body).toMatchObject({
      title: 'Mine',
      brief: { language: 'Spanish' },
      video: { format: 'wide' },
    });
  });

  it('explains what is wrong with bad input', async () => {
    const { status, body } = await h.call<ApiErrorBody>('POST', '/projects', { title: '' });
    expect(status).toBe(422);
    expect(body.error.fields).toHaveProperty('title');
  });

  it('answers 404 for a missing project', async () => {
    expect((await h.call('GET', '/projects/nope')).status).toBe(404);
  });
});

describe('scripts', () => {
  it('maps names to characters, cleans the text and keeps only who speaks', async () => {
    await addProvider('llm');
    const [first, second] = await cast();
    h.fakes.answer = () => ({
      title: 'Skies',
      lines: [
        draft((first?.name ?? '').toUpperCase(), '(sighs) **Why** is it blue?'),
        draft(second?.name ?? '', `${second?.name}: “Physics.”`),
        draft('Nobody', 'Oh.'),
      ],
    });
    const { body } = await h.call<GenerateScriptResult>('POST', '/scripts/generate', {
      brief: { idea: 'The sky' },
    });
    expect(body.lines.map((line) => line.text)).toEqual(['Why is it blue?', 'Physics.', 'Oh.']);
    expect(body.lines.map((line) => line.characterId)).toEqual([first?.id, second?.id, first?.id]);
    expect(body.cast).toEqual([first?.id, second?.id]);
  });

  it('never returns more characters than a project can hold', async () => {
    await addProvider('llm');
    const names = Array.from({ length: 10 }, (_, index) => `Extra ${index}!`);
    for (const name of names) await h.call('POST', '/characters', { name });
    h.fakes.answer = () => ({ title: 'Crowd', lines: names.map((name) => draft(name, 'Hi')) });
    const { body } = await h.call<GenerateScriptResult>('POST', '/scripts/generate', {
      brief: { idea: 'A crowd' },
    });
    expect(body.cast).toHaveLength(8);
    expect((await h.call('POST', '/projects', body)).status).toBe(201);
  });

  it('says what to do when no model is set up', async () => {
    const { status, body } = await h.call<ApiErrorBody>('POST', '/scripts/generate', {
      brief: { idea: 'The sky' },
    });
    expect(status).toBe(409);
    expect(body.error).toMatchObject({ code: 'not_configured' });
  });

  it('suggests a rewrite without saving it', async () => {
    await addProvider('llm');
    const project = await projectWithLines();
    h.fakes.answer = () => ({ text: 'Hey!' });
    const { body } = await h.call<ScriptLine>('POST', `/projects/${project.id}/lines/rewrite`, {
      lineId: 'l0',
      action: 'shorter',
    });
    expect(body).toMatchObject({ id: 'l0', text: 'Hey!' });
    expect(h.fakes.prompts[0]).toContain('>>> ');
    const saved = await h.call<Project>('GET', `/projects/${project.id}`);
    expect(saved.body.lines[0]?.text).toBe('Hello there');
  });

  it('translates into a copy and refuses to lose lines', async () => {
    await addProvider('llm');
    const project = await projectWithLines();
    h.fakes.answer = () => ({ title: 'Prueba', lines: ['Hola', 'Adiós'] });
    const url = `/projects/${project.id}/translate`;
    const { body } = await h.call<Project>('POST', url, { language: 'Spanish' });
    expect(body.id).not.toBe(project.id);
    expect(body).toMatchObject({ title: 'Prueba', brief: { language: 'Spanish' } });
    h.fakes.answer = () => ({ title: 'Prueba', lines: ['Hola'] });
    expect((await h.call('POST', url, { language: 'Spanish' })).status).toBe(502);
  });

  it('keeps going when one idea in a batch fails', async () => {
    await addProvider('llm');
    let calls = 0;
    h.fakes.answer = async () => {
      if (++calls === 2) throw new Error('Model fell over');
      return { title: `Video ${calls}`, lines: [draft('x', 'Hi')] };
    };
    const { body } = await h.call<BatchResult>('POST', '/batch', {
      ideas: ['one', 'two', 'three'],
    });
    expect(body.items.map((item) => item.error)).toEqual([null, 'Model fell over', null]);
    expect((await h.call<ProjectSummary[]>('GET', '/projects')).body).toHaveLength(2);
  });
});

describe('providers', () => {
  it('never returns or stores a readable key', async () => {
    const key = 'sk-secret-value-1234';
    const created = await addProvider('llm', { apiKey: key });
    expect(created).toMatchObject({ hasKey: true, keyHint: '1234' });
    const { body } = await h.call<ProviderConfig[]>('GET', '/providers');
    expect(JSON.stringify(body)).not.toContain('secret');
    for (const file of ['brainrot-lab.db', 'brainrot-lab.db-wal']) {
      const stored = await readFile(path.join(h.config.storageDir, file), 'latin1').catch(() => '');
      expect(stored).not.toContain('secret-value');
    }
    await h.restart();
    h.fakes.answer = () => ({ title: 'T', lines: [draft('x', 'Hi')] });
    await h.call('POST', '/scripts/generate', { brief: { idea: 'x' } });
    expect(h.fakes.connections.at(-1)?.apiKey).toBe(key);
  });

  it('switches the model and keeps the key', async () => {
    const { id } = await addProvider('llm');
    const url = `/providers/${id}`;
    const { body } = await h.call<ProviderConfig>('PATCH', url, { model: 'fake-2' });
    expect(body).toMatchObject({ hasKey: true, enabled: true, model: 'fake-2' });
    h.fakes.answer = () => ({ title: 'T', lines: [draft('x', 'Hi')] });
    await h.call('POST', '/scripts/generate', { brief: { idea: 'x' } });
    expect(h.fakes.connections.at(-1)).toMatchObject({ model: 'fake-2', apiKey: 'test-key' });
  });

  it('needs a key', async () => {
    await addProvider('llm', { apiKey: undefined });
    const { status, body } = await h.call<ApiErrorBody>('POST', '/scripts/generate', {
      brief: { idea: 'x' },
    });
    expect(status).toBe(409);
    expect(body.error.message).toMatch(/Add an API key/);
  });

  it('makes the first provider the default and hands over when it is removed', async () => {
    const [first, second] = [await addProvider('tts'), await addProvider('tts')];
    const current = async () => (await h.call<AppSettings>('GET', '/settings')).body.defaultTtsId;
    expect(await current()).toBe(first?.id);
    await h.call('DELETE', `/providers/${first?.id}`);
    expect(await current()).toBe(second?.id);
  });

  it('becomes the default again when it is turned back on', async () => {
    const { id } = await addProvider('llm');
    const current = async () => (await h.call<AppSettings>('GET', '/settings')).body.defaultLlmId;
    await h.call('PATCH', `/providers/${id}`, { enabled: false });
    expect(await current()).toBeNull();
    await h.call('PATCH', `/providers/${id}`, { enabled: true });
    expect(await current()).toBe(id);
  });
});

describe('settings', () => {
  it('keeps other settings when one changes', async () => {
    await h.call('PATCH', '/settings', { houseStyle: 'Be brief' });
    const { body } = await h.call<AppSettings>('PATCH', '/settings', { temperature: 0.2 });
    expect(body).toMatchObject({ houseStyle: 'Be brief', temperature: 0.2 });
  });
});

describe('renders', () => {
  it('clones each voice sample and serves the result', async () => {
    await addProvider('tts');
    const project = await projectWithLines();
    const queued = await h.call<Render>('POST', `/projects/${project.id}/renders`, {});
    expect(queued.status).toBe(201);
    const render = await finished(queued.body.id);
    expect(render).toMatchObject({ status: 'completed', progress: 1, duration: 4, error: null });
    expect(h.fakes.scenes[0]?.lines[0]?.words.map(({ word }) => word)).toEqual(['Hello', 'there']);
    const voices = (await cast()).slice(0, 2).map((character) => character.voice?.voiceId);
    expect(voices).toEqual(['clone-1', 'clone-2']);

    const range = await h.app.inject({
      url: render.videoUrl ?? '',
      headers: { host: 'localhost', range: 'bytes=2-4' },
    });
    expect([range.statusCode, range.body]).toEqual([206, '234']);
    const download = await h.app.inject({
      url: `${render.videoUrl}?download=1`,
      headers: { host: 'localhost' },
    });
    expect(download.headers['content-disposition']).toContain('filename="Test.mp4"');
  });

  it('does not pay for the same line twice', async () => {
    await addProvider('tts');
    const project = await projectWithLines();
    for (let i = 0; i < 2; i++) {
      const { body } = await h.call<Render>('POST', `/projects/${project.id}/renders`, {});
      await finished(body.id);
    }
    expect(h.fakes.spoken).toHaveLength(2);
  });

  it('cancels a running video and starts the next one', async () => {
    await addProvider('tts');
    let started = 0;
    h.fakes.render = (_scene, { signal }) =>
      started++ > 0
        ? Promise.resolve()
        : new Promise((_, reject) => {
            signal?.addEventListener('abort', () => reject(new Error('killed')), { once: true });
          });
    const project = await projectWithLines();
    const queue = async () =>
      (await h.call<Render>('POST', `/projects/${project.id}/renders`, {})).body.id;
    const [first, second] = [await queue(), await queue()];
    await vi.waitFor(() => expect(started).toBe(1));
    expect((await h.call<Render>('POST', `/renders/${first}/cancel`)).body.status).toBe(
      'cancelled',
    );
    expect((await finished(second)).status).toBe('completed');
  });

  it('resumes after any number of clean restarts', async () => {
    await addProvider('tts');
    let interrupted = false;
    h.fakes.render = (_scene, { signal }) => {
      if (interrupted) return Promise.resolve();
      return new Promise((_, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('killed')), { once: true });
      });
    };
    const project = await projectWithLines();
    const { body } = await h.call<Render>('POST', `/projects/${project.id}/renders`, {});
    await vi.waitFor(() => expect(h.fakes.scenes).toHaveLength(1));
    for (let restarts = 1; restarts <= 3; restarts++) {
      interrupted = restarts === 3;
      await h.restart();
      await vi.waitFor(() => expect(h.fakes.scenes).toHaveLength(restarts + 1));
    }
    expect((await finished(body.id)).status).toBe('completed');
  });

  it('never replaces a chosen voice because its provider is off', async () => {
    const chosen = await addProvider('tts');
    await addProvider('tts');
    const project = await projectWithLines(['Only me']);
    const voice = { providerId: chosen.id, voiceId: 'my-choice' };
    await h.call('PATCH', `/characters/${project.lines[0]?.characterId}`, { voice });
    await h.call('PATCH', `/providers/${chosen.id}`, { enabled: false });
    const { status, body } = await h.call<ApiErrorBody>(
      'POST',
      `/projects/${project.id}/renders`,
      {},
    );
    expect(status).toBe(409);
    expect(body.error.message).toContain('turned off');
    expect((await cast())[0]?.voice).toMatchObject(voice);
  });

  it('recovers after a provider returned unreadable audio', async () => {
    await addProvider('tts');
    const project = await projectWithLines(['Only me']);
    const render = async () =>
      finished((await h.call<Render>('POST', `/projects/${project.id}/renders`, {})).body.id);
    h.fakes.speech = (text) => `broken ${text}`;
    expect((await render()).status).toBe('failed');
    h.fakes.speech = (text) => text;
    expect((await render()).status).toBe('completed');
  });

  it('asks for gameplay before doing any work', async () => {
    await addProvider('tts');
    const project = await projectWithLines();
    for (const { id } of (await h.call<Asset[]>('GET', '/assets?kind=background')).body) {
      await h.call('DELETE', `/assets/${id}`);
    }
    const { status, body } = await h.call<ApiErrorBody>(
      'POST',
      `/projects/${project.id}/renders`,
      {},
    );
    expect(status).toBe(409);
    expect(body.error.message).toContain('Upload gameplay');
    expect(h.fakes.spoken).toHaveLength(0);
  });

  it('refuses an empty script', async () => {
    await addProvider('tts');
    const project = await projectWithLines([' ']);
    expect((await h.call('POST', `/projects/${project.id}/renders`, {})).status).toBe(422);
  });
});

const upload = (filename: string, content: string, query = 'kind=background') => {
  const boundary = 'xxx';
  return h.app.inject({
    method: 'POST',
    url: `/api/assets?${query}`,
    headers: { host: 'localhost', 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n${content}\r\n--${boundary}--\r\n`,
  });
};

describe('uploads', () => {
  it('stores, serves and deletes a file', async () => {
    const response = await upload('My clip.mp4', 'video bytes');
    expect(response.statusCode).toBe(201);
    const asset = response.json<Asset>();
    expect(asset).toMatchObject({ name: 'My clip', mime: 'video/mp4' });
    const file = await h.app.inject({ url: asset.url, headers: { host: 'localhost' } });
    expect([file.body, file.headers['content-type']]).toEqual(['video bytes', 'video/mp4']);
    expect((await h.call('DELETE', `/assets/${asset.id}`)).status).toBe(204);
    expect((await h.call('GET', `/assets/${asset.id}/file`)).status).toBe(404);
  });

  it('rejects the wrong type and unreadable files', async () => {
    expect((await upload('page.svg', '<svg/>', 'kind=image')).statusCode).toBe(422);
    expect((await upload('fake.mp4', 'broken')).statusCode).toBe(422);
  });
});

describe('bringing your own character', () => {
  it('cuts out the image and keeps the original', async () => {
    const original = await uploadAs('image', 'hero.jpg', 'photo');
    expect(original.transparent).toBe(false);
    const { status, body } = await h.call<Asset>(
      'POST',
      `/assets/${original.id}/remove-background`,
      {},
    );
    expect(status).toBe(201);
    expect(body).toMatchObject({ name: 'hero', mime: 'image/png', transparent: true });
    expect((await h.call<Asset[]>('GET', '/assets?kind=image')).body).toHaveLength(2);
  });

  it('deletes pictures nobody uses after a day', async () => {
    const [idle, talking, unused] = [
      await uploadAs('image', 'idle.png', 'cutout'),
      await uploadAs('image', 'talking.png', 'cutout'),
      await uploadAs('image', 'original.png', 'photo'),
    ];
    const [first] = await cast();
    const input = { imageAssetId: idle.id, talkingImageAssetId: talking.id };
    await h.call('PATCH', `/characters/${first?.id}`, input);
    const images = async () =>
      (await h.call<Asset[]>('GET', '/assets?kind=image')).body.map(({ id }) => id);
    await h.restart();
    expect(await images()).toContain(unused.id);

    const tomorrow = Date.now() + 25 * 60 * 60 * 1000;
    vi.spyOn(Date, 'now').mockReturnValue(tomorrow);
    try {
      await h.restart();
      await vi.waitFor(async () => expect(await images()).not.toContain(unused.id));
      expect((await images()).sort()).toEqual([idle.id, talking.id].sort());
      expect((await h.call<Asset[]>('GET', '/assets?kind=background')).body).toHaveLength(1);
      expect((await cast())[0]?.voiceSampleUrl).not.toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('asks for a voice sample, cleans it, and clones it once', async () => {
    await addProvider('tts');
    const [first] = await cast();
    const url = `/characters/${first?.id}`;
    await h.call('PATCH', url, { voiceSampleAssetId: null });
    const project = await projectWithLines(['Only me']);
    const render = () => h.call<Render>('POST', `/projects/${project.id}/renders`, {});
    const refused = await h.call<ApiErrorBody>('POST', `/projects/${project.id}/renders`, {});
    expect(refused.status).toBe(422);
    expect(refused.body.error.message).toBe('Upload a voice sample for Ada first.');

    const sample = await uploadAs('voice-sample', 'me.m4a', 'my voice');
    expect(sample).toMatchObject({ mime: 'audio/mpeg', transparent: null });
    await h.call('PATCH', url, { voiceSampleAssetId: sample.id });
    expect((await finished((await render()).body.id)).status).toBe('completed');
    expect((await finished((await render()).body.id)).status).toBe('completed');
    expect(h.fakes.cloned).toHaveLength(1);
    expect(new TextDecoder().decode(h.fakes.cloned[0]?.file)).toBe('clean my voice');
    expect((await cast())[0]?.voice?.voiceId).toBe('clone-1');

    const replacement = await uploadAs('voice-sample', 'better.mp3', 'better voice');
    expect((await h.call('GET', `/assets/${sample.id}/file`)).status).toBe(200);
    const { body } = await h.call<Character>('PATCH', url, { voiceSampleAssetId: replacement.id });
    expect(body.voice).toBeNull();
    // Nobody uses the old recording any more, so it is gone.
    expect((await h.call('GET', `/assets/${sample.id}/file`)).status).toBe(404);

    const clone = () => h.call<Character>('POST', `${url}/voice`, {});
    const newest = await uploadAs('voice-sample', 'newest.mp3', 'newest voice');
    const gate = Promise.withResolvers<void>();
    h.fakes.cloning = gate.promise;
    const outdated = clone();
    await vi.waitFor(() => expect(h.fakes.cloned).toHaveLength(2));
    await h.call('PATCH', url, { voiceSampleAssetId: newest.id });
    gate.resolve();
    expect((await outdated).body.voice).toBeNull();
    h.fakes.cloned.length = 1;
    const [one, two] = await Promise.all([clone(), clone()]);
    expect(one.body.voice).toEqual(two.body.voice);
    expect(h.fakes.cloned).toHaveLength(2);
  });
});
