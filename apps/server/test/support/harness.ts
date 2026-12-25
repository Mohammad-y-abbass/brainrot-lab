import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ProviderType, VoiceInfo } from '@brainrot-lab/shared';
import type { FastifyInstance, InjectOptions } from 'fastify';
import type { AiRegistry, CloneInput, Connection, LlmClient, TtsClient } from '../../src/ai/types';
import { createApp } from '../../src/app';
import { type Config, loadConfig } from '../../src/config';
import type { CutoutEngine, MediaEngine } from '../../src/services/media';
import type { RenderOptions, Scene } from '../../src/video/types';

const type = (kind: ProviderType['kind']): ProviderType => ({
  type: `fake-${kind}`,
  kind,
  name: `Fake ${kind}`,
  description: '',
  defaultModel: 'fake-1',
  setupUrl: '',
});

const voice = (id: string): VoiceInfo => ({
  id,
  name: id,
  language: null,
  description: null,
  previewUrl: null,
  cloned: true,
});

/** Scripted stand-ins for the network and FFmpeg. Tests replace the parts they care about. */
export class Fakes {
  connections: Connection[] = [];
  prompts: string[] = [];
  spoken: string[] = [];
  scenes: Scene[] = [];
  answer: () => unknown = () => {
    throw new Error('No answer scripted');
  };
  render: (scene: Scene, options: RenderOptions) => Promise<void> = async () => {};
  speech = (text: string) => text;

  readonly registry: AiRegistry = {
    types: [type('llm'), type('tts')],
    llm: (connection): LlmClient => {
      this.connections.push(connection);
      return {
        generateObject: async (input) => {
          this.prompts.push(input.prompt);
          return input.schema.parse(await this.answer());
        },
        listModels: async () => [{ id: 'fake-1', name: 'Fake 1' }],
        test: async () => 'Connected',
      };
    },
    tts: (): TtsClient => ({
      cloneVoice: async (input) => {
        this.cloned.push(input);
        await this.cloning;
        return voice(`clone-${this.cloned.length}`);
      },
      synthesize: async ({ text }) => {
        this.spoken.push(text);
        return { data: new TextEncoder().encode(this.speech(text)), format: 'wav' };
      },
      listVoices: async () => [voice('clone-1')],
      test: async () => 'Connected',
    }),
  };

  cloned: CloneInput[] = [];
  /** Clones finish once this settles. */
  cloning: Promise<void> = Promise.resolve();

  readonly cutout: CutoutEngine = {
    isTransparent: async (file) => (await readFile(file, 'utf8')).startsWith('cutout'),
    removeBackground: async ({ path: input, outPath }) => {
      await writeFile(outPath, `cutout of ${await readFile(input, 'utf8')}`);
    },
  };

  readonly media: MediaEngine = {
    probe: async (file) => {
      const text = await readFile(file, 'utf8');
      if (text.startsWith('broken')) throw new Error('unreadable');
      return {
        duration: text.startsWith('clean') ? 20 : 2,
        width: 10,
        height: 10,
        hasVideo: true,
        hasAudio: true,
      };
    },
    makePoster: (_video, out) => writeFile(out, 'poster'),
    prepareVoiceSample: async (input, out) =>
      writeFile(out, `clean ${await readFile(input, 'utf8')}`),
    detect: async () => ({ ok: true, version: '8.0', encoders: [] }),
    renderScene: async (scene, options) => {
      this.scenes.push(scene);
      await this.render(scene, options);
      options.signal?.throwIfAborted();
      const at = (name: string) => path.join(options.outDir, name);
      await writeFile(at('video.mp4'), '0123456789');
      await copyFile(at('video.mp4'), at('poster.jpg'));
      await writeFile(at('captions.srt'), 'srt');
      await writeFile(at('captions.vtt'), 'WEBVTT');
      return {
        videoPath: at('video.mp4'),
        posterPath: at('poster.jpg'),
        srtPath: at('captions.srt'),
        vttPath: at('captions.vtt'),
        duration: 4,
      };
    },
  };
}

export interface Harness {
  app: FastifyInstance;
  fakes: Fakes;
  config: Config;
  call<T = never>(
    method: InjectOptions['method'],
    url: string,
    body?: unknown,
  ): Promise<{ status: number; body: T }>;
  /** Closes the server and opens a new one on the same storage folder. */
  restart(): Promise<void>;
  close(): Promise<void>;
}

export async function createHarness(overrides: Partial<Config> = {}): Promise<Harness> {
  const storageDir = await mkdtemp(path.join(os.tmpdir(), 'brainrot-lab-test-'));
  const config: Config = {
    ...loadConfig({}),
    storageDir,
    webDir: path.join(storageDir, 'no-web'),
    ...overrides,
  };
  const fakes = new Fakes();
  const open = async () => {
    const app = await createApp({
      config,
      registry: fakes.registry,
      media: fakes.media,
      cutout: fakes.cutout,
    });
    await app.ready();
    return app;
  };
  const harness: Harness = {
    app: await open(),
    fakes,
    config,
    async call<T>(method: InjectOptions['method'], url: string, body?: unknown) {
      const response = await harness.app.inject({
        method,
        url: `/api${url}`,
        headers: { host: 'localhost:3000' },
        ...(body === undefined ? {} : { payload: body as object }),
      });
      const json = response.headers['content-type']?.includes('json');
      return { status: response.statusCode, body: (json ? response.json() : response.body) as T };
    },
    async restart() {
      await harness.app.close();
      harness.app = await open();
    },
    async close() {
      await harness.app.close();
      await rm(storageDir, { recursive: true, force: true });
    },
  };
  return harness;
}
