import type { ServerResponse } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  type ApiErrorBody,
  type AppSettings,
  type Asset,
  type BatchBody,
  type BatchResult,
  type Character,
  type ContinueScriptBody,
  type CreateProjectBody,
  characterInputSchema,
  type GenerateScriptBody,
  type GenerateScriptResult,
  type Project,
  type ProjectPatch,
  type ProjectSummary,
  type ProviderInput,
  type Render,
  type RewriteLineBody,
  type ServerEvent,
  type SystemStatus,
  type VoiceInfo,
} from '@brainrot-lab/shared';
import { backgroundArt, figureArt, sampleVideo, toneWav } from './art';
import {
  emptyState,
  fullState,
  line,
  type MockState,
  newId,
  PROVIDER_TYPES,
  project,
  provider,
  render,
} from './data';

export class MockError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorBody['error']['code'],
    message: string,
  ) {
    super(message);
  }
}

export interface Upload {
  type: string;
  bytes: Buffer;
}

type Scenario = 'full' | 'empty' | 'locked' | 'down' | 'failing';
type Handler = (parameters: string[], body: unknown, url: URL) => unknown;

const blob = (content: string | Buffer, type: string) =>
  new Blob([typeof content === 'string' ? content : new Uint8Array(content)], { type });
const svg = (content: string | Buffer) => blob(content, 'image/svg+xml');

const VOICES: VoiceInfo[] = [voice('clone-1', 'Marcus'), voice('clone-2', 'Dana')];

function voice(id: string, name: string): VoiceInfo {
  return { id, name, language: null, description: null, previewUrl: null, cloned: true };
}

export class Mock {
  private state: MockState = fullState();
  private scenario: Scenario = 'full';
  private signedIn = false;
  private readonly listeners = new Set<ServerResponse>();
  private readonly files = new Map<string, Upload>();
  private readonly routes: [method: string, pattern: RegExp, handler: Handler][] = [];

  constructor() {
    this.addRoutes();
  }

  events(response: ServerResponse): void {
    if (this.scenario === 'down') {
      response.writeHead(503).end();
      return;
    }
    response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    response.write(':ok\n\n');
    this.listeners.add(response);
    response.on('close', () => this.listeners.delete(response));
  }

  async answer(method: string, url: URL, body: unknown): Promise<unknown> {
    const path = url.pathname;
    const scenario = /^\/mock\/scenario\/(\w+)$/.exec(path)?.[1];
    if (scenario) return this.switchTo(scenario as Scenario);
    if (this.scenario === 'down') throw new MockError(503, 'internal', 'Down');
    const open = path === '/status' || path.startsWith('/auth') || path.startsWith('/mock');
    if (this.scenario === 'locked' && !this.signedIn && !open) {
      throw new MockError(401, 'unauthorized', 'Sign in to continue.');
    }
    if (this.scenario === 'failing' && method !== 'GET') {
      await sleep(500);
      throw new MockError(
        500,
        'provider',
        'Anthropic is overloaded. Wait a minute, then try again.',
      );
    }
    for (const [verb, pattern, handler] of this.routes) {
      const match = verb === method ? pattern.exec(path) : null;
      if (match) return handler(match.slice(1).map(decodeURIComponent), body, url);
    }
    throw new MockError(404, 'not_found', `Nothing at ${path}.`);
  }

  private switchTo(scenario: Scenario): { scenario: Scenario } {
    this.scenario = scenario;
    this.signedIn = false;
    this.state = scenario === 'empty' ? emptyState() : fullState();
    for (const listener of this.listeners) listener.end();
    return { scenario };
  }

  private emit(event: ServerEvent): void {
    const message = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const listener of this.listeners) listener.write(message);
  }

  private on(method: string, path: string, handler: Handler): void {
    this.routes.push([method, new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`), handler]);
  }

  private find<K extends 'projects' | 'renders' | 'characters' | 'assets' | 'providers'>(
    list: K,
    id: string | undefined,
  ): MockState[K][number] {
    const items: MockState[K][number][] = this.state[list];
    const found = items.find((item) => item.id === id);
    if (!found) throw new MockError(404, 'not_found', 'That doesn’t exist any more.');
    return found;
  }

  private remove(list: keyof Omit<MockState, 'settings'>, id: string | undefined): void {
    const items: { id: string }[] = this.state[list];
    const index = items.findIndex((item) => item.id === id);
    if (index !== -1) items.splice(index, 1);
  }

  private addRoutes(): void {
    this.addSystemRoutes();
    this.addProjectRoutes();
    this.addRenderRoutes();
    this.addLibraryRoutes();
    this.addProviderRoutes();
  }

  private addSystemRoutes(): void {
    this.on('GET', '/status', (): SystemStatus => {
      const { providers, characters, assets } = this.state;
      const has = (kind: string) => providers.some((entry) => entry.kind === kind && entry.enabled);
      return {
        version: '1.0.0',
        ffmpeg: { ok: true, version: '7.1.1' },
        encoders: ['nvenc'],
        storageBytes: 1_840_000_000,
        auth: { enabled: this.scenario === 'locked', authenticated: this.signedIn },
        setup: {
          llm: has('llm'),
          tts: has('tts'),
          characters: characters.length,
          voicedCharacters: characters.filter((entry) => entry.voice).length,
          backgrounds: assets.filter((entry) => entry.kind === 'background').length,
        },
      };
    });
    this.on('POST', '/auth/login', (_, body) => {
      if ((body as { password: string }).password !== 'demo') {
        throw new MockError(401, 'unauthorized', 'Wrong password.');
      }
      this.signedIn = true;
    });
    this.on('POST', '/auth/logout', () => {
      this.signedIn = false;
    });
    this.on('GET', '/settings', () => this.state.settings);
    this.on('PATCH', '/settings', (_, body) => {
      Object.assign(this.state.settings, body as Partial<AppSettings>);
      return this.state.settings;
    });
    this.on('GET', '/mock/figure/:color.svg', ([color = '']) => svg(figureArt(color)));
    this.on('GET', '/mock/scene/:seed.svg', ([seed]) => svg(backgroundArt(Number(seed))));
  }

  private addProjectRoutes(): void {
    this.on('GET', '/projects', (): ProjectSummary[] =>
      this.state.projects
        .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(({ id, title, lines, cast, video, updatedAt }) => ({
          id,
          title,
          cast,
          updatedAt,
          lineCount: lines.length,
          format: video.format,
          latestRender: this.state.renders.find((entry) => entry.projectId === id) ?? null,
        })),
    );
    this.on('POST', '/projects', (_, body) => {
      const { brief, ...rest } = body as CreateProjectBody;
      const base = project('Untitled video');
      return this.addProject({
        ...base,
        ...(rest as ProjectPatch),
        brief: { ...base.brief, ...brief },
        video: this.state.settings.video,
        updatedAt: new Date().toISOString(),
      });
    });
    this.on('GET', '/projects/:id', async ([id]) => {
      await sleep(150);
      return this.find('projects', id);
    });
    this.on('PATCH', '/projects/:id', async ([id], body) => {
      await sleep(250);
      const found = this.find('projects', id);
      return Object.assign(found, body, { updatedAt: new Date().toISOString() });
    });
    this.on('DELETE', '/projects/:id', ([id]) => this.remove('projects', id));
    this.on('POST', '/projects/:id/duplicate', ([id]) => {
      const source = this.find('projects', id);
      return this.addProject({
        ...structuredClone(source),
        id: newId('prj'),
        title: `${source.title} (copy)`,
      });
    });
    this.on('POST', '/projects/:id/lines/rewrite', async ([id], body) => {
      await sleep(900);
      const { lineId } = body as RewriteLineBody;
      const found = this.find('projects', id).lines.find((entry) => entry.id === lineId);
      if (!found) throw new MockError(404, 'not_found', 'That line isn’t saved yet. Try again.');
      return { ...found, text: 'A hot dog is a taco that gave up halfway.', emotion: 'sarcastic' };
    });
    this.on('POST', '/projects/:id/lines/continue', async (_, body) => {
      await sleep(1200);
      const lines = [
        line('dana', 'If I fold a pizza, what have I done?'),
        line('marcus', 'A crime, in several countries.', { emotion: 'sarcastic' }),
        line('coach', 'At least someone holds the pizza.', { emotion: 'sad' }),
      ];
      return lines.slice(0, (body as ContinueScriptBody).count ?? 3);
    });
    this.on('POST', '/projects/:id/translate', async ([id], body) => {
      await sleep(900);
      const source = structuredClone(this.find('projects', id));
      const { language } = body as { language: string };
      return this.addProject({
        ...source,
        id: newId('prj'),
        title: `${source.title} (${language})`,
        brief: { ...source.brief, language },
      });
    });
    this.on('POST', '/projects/:id/publish-kit', async ([id]) => {
      await sleep(900);
      const publishKit = {
        titles: [
          'Is a hot dog a sandwich? Case closed.',
          'An owl ruins lunch',
          'Cereal is soup now',
        ],
        description:
          'Fizz asks the question nobody can answer calmly. Quill answers it calmly. It does not help.\n\nWhose side are you on?',
        hashtags: ['hotdog', 'sandwich', 'debate', 'comedy', 'shorts'],
      };
      return Object.assign(this.find('projects', id), { publishKit }).publishKit;
    });
    this.on('POST', '/scripts/generate', async (_, body): Promise<GenerateScriptResult> => {
      await sleep(2500);
      const { cast = [] } = body as GenerateScriptBody;
      const [a = 'marcus', b = 'dana'] = cast;
      return {
        title: 'The oat milk incident',
        cast: [a, b],
        lines: [
          line(b, 'Who finished the oat milk?', { emotion: 'angry' }),
          line(a, 'Finished is a strong word. There is a drop.'),
          line(b, 'You put the empty carton back in the fridge.'),
          line(a, 'I was preserving the evidence.', { emphasis: true }),
        ],
      };
    });
    this.on('POST', '/batch', async (_, body): Promise<BatchResult> => {
      await sleep(2500);
      const { ideas } = body as BatchBody;
      const items = ideas.map((idea, index) => {
        if (index === 1) {
          return {
            idea,
            projectId: null,
            renderId: null,
            error: 'The model gave no usable script.',
          };
        }
        const made = this.addProject(project(idea, { lines: [line('marcus', idea)] }));
        return { idea, projectId: made.id, renderId: null, error: null };
      });
      return { items };
    });
  }

  private addProject(added: Project): Project {
    this.state.projects.push(added);
    return added;
  }

  private addRenderRoutes(): void {
    this.on('GET', '/renders', () => this.state.renders);
    this.on('POST', '/projects/:id/renders', ([id], body) =>
      this.startRender(this.find('projects', id), (body as Pick<Render, 'quality'>).quality),
    );
    this.on('POST', '/renders/:id/cancel', ([id]) => {
      const found = Object.assign(this.find('renders', id), { status: 'cancelled' as const });
      this.emit({ type: 'render', render: found });
      return found;
    });
    this.on('POST', '/renders/:id/retry', ([id]) => {
      const found = this.find('renders', id);
      return this.startRender(this.find('projects', found.projectId), found.quality);
    });
    this.on('DELETE', '/renders/:id', ([id = '']) => {
      this.remove('renders', id);
      this.emit({ type: 'render-deleted', id });
    });
    this.on('GET', '/renders/:id/video', async () => this.video());
    this.on('GET', '/renders/:id/poster', ([id = '']) =>
      svg(backgroundArt(id.length + id.charCodeAt(id.length - 1))),
    );
    this.on('GET', '/renders/:id/(srt|vtt)', () =>
      blob('WEBVTT\n\n00:00.000 --> 00:03.000\nStop everything.\n', 'text/vtt'),
    );
  }

  private startRender(from: Project, quality: Render['quality'] = 'standard'): Render {
    const started = render(from, {
      quality,
      status: 'queued',
      stage: 'queued',
      progress: 0,
      createdAt: new Date().toISOString(),
    });
    this.state.renders.unshift(started);
    void this.runRender(started, from);
    return started;
  }

  private async runRender(target: Render, from: Project): Promise<void> {
    const stages = ['voices', 'video'] as const;
    for (let step = 1; step <= 20; step++) {
      await sleep(500);
      if (target.status === 'cancelled') return;
      const stage = stages[Math.min(2, Math.floor(step / 7))] ?? 'video';
      const message = stage === 'voices' ? `Recording line ${step} of 7` : '';
      Object.assign(target, { status: 'running', stage, progress: step / 20, message });
      this.emit({ type: 'render', render: target });
    }
    Object.assign(target, render(from, { id: target.id, createdAt: target.createdAt }));
    this.emit({ type: 'render', render: target });
  }

  private async video(): Promise<Blob> {
    const file = await sampleVideo();
    if (!file) throw new MockError(404, 'not_found', 'Install FFmpeg to get a sample video.');
    return blob(file, 'video/mp4');
  }

  private addLibraryRoutes(): void {
    this.on('GET', '/characters', () => this.state.characters);
    this.on('POST', '/characters', (_, body) => {
      const added = this.withImages({
        ...characterInputSchema.parse(body),
        id: newId('chr'),
        imageUrl: null,
        talkingImageUrl: null,
        voiceSampleUrl: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      this.state.characters.push(added);
      return added;
    });
    this.on('PATCH', '/characters/:id', ([id], body) =>
      Object.assign(
        this.find('characters', id),
        this.withImages({ ...this.find('characters', id), ...(body as Partial<Character>) }),
      ),
    );
    this.on('DELETE', '/characters/:id', ([id]) => this.remove('characters', id));
    this.on('GET', '/assets', (_, __, url) =>
      this.state.assets.filter((entry) => entry.kind === url.searchParams.get('kind')),
    );
    this.on('POST', '/assets', async (_, body, url) => {
      await sleep(600);
      const kind = url.searchParams.get('kind') as Asset['kind'];
      return this.addAsset(kind, url.searchParams.get('name') ?? 'Upload', body as Upload);
    });
    this.on('POST', '/assets/:id/remove-background', async ([id = '']) => {
      await sleep(1500);
      const file = this.files.get(id);
      if (!file) throw new MockError(404, 'not_found', 'That picture is gone.');
      const cutout = this.addAsset('image', 'Cut-out', {
        type: 'image/svg+xml',
        bytes: Buffer.from(figureArt('B4532A')),
      });
      return Object.assign(cutout, { transparent: true });
    });
    this.on('POST', '/characters/:id/voice', async ([id]) => {
      await sleep(3000);
      const character = this.find('characters', id);
      const voice = { providerId: 'fish', voiceId: 'clone-1', label: character.name, speed: 1 };
      return Object.assign(character, { voice });
    });
    this.on('PATCH', '/assets/:id', ([id], body) => Object.assign(this.find('assets', id), body));
    this.on('DELETE', '/assets/:id', ([id]) => this.remove('assets', id));
    this.on('GET', '/assets/:id/file', ([id = '']) => {
      const file = this.files.get(id);
      if (file) return blob(file.bytes, file.type);
      return id.startsWith('bg') ? this.video() : blob(toneWav(4), 'audio/wav');
    });
  }

  private addAsset(kind: Asset['kind'], name: string, file: Upload): Asset {
    const id = newId('ast');
    this.files.set(id, file);
    const url = `/api/assets/${id}/file`;
    const added: Asset = {
      ...{ id, kind, name, url, mime: file.type, size: file.bytes.length },
      ...{ duration: kind === 'image' ? null : 24, width: null, height: null, posterUrl: null },
      transparent: kind === 'image' ? false : null,
      createdAt: new Date().toISOString(),
    };
    if (kind === 'background') added.posterUrl = '/api/mock/scene/5.svg';
    this.state.assets.unshift(added);
    this.emit({ type: 'asset', asset: added });
    return added;
  }

  private withImages(character: Character): Character {
    const url = (id: string | null) =>
      this.state.assets.find((entry) => entry.id === id)?.url ?? null;
    return {
      ...character,
      imageUrl: url(character.imageAssetId),
      talkingImageUrl: url(character.talkingImageAssetId),
      voiceSampleUrl: url(character.voiceSampleAssetId),
    };
  }

  private addProviderRoutes(): void {
    this.on('GET', '/providers/types', () => PROVIDER_TYPES);
    this.on('GET', '/providers', () => this.state.providers);
    this.on('POST', '/providers', (_, body) => {
      const { apiKey, ...input } = body as ProviderInput;
      const added = provider({ ...input, ...(apiKey ? key(apiKey) : {}) });
      this.state.providers.push(added);
      return added;
    });
    this.on('PATCH', '/providers/:id', ([id], body) => {
      const { apiKey, ...input } = body as Partial<ProviderInput>;
      const change = apiKey ? key(apiKey) : apiKey === null ? { hasKey: false, keyHint: null } : {};
      return Object.assign(this.find('providers', id), input, change);
    });
    this.on('DELETE', '/providers/:id', ([id]) => this.remove('providers', id));
    this.on('POST', '/providers/:id/test', async ([id]) => {
      await sleep(700);
      const { type, name, model } = this.find('providers', id);
      return type === 'fish-audio'
        ? {
            ok: false,
            message: `${name} didn’t accept the key. Check it and save again.`,
            latencyMs: 210,
          }
        : { ok: true, message: `${model ?? name} answered`, latencyMs: 640 };
    });
    this.on('GET', '/providers/:id/models', async () => {
      await sleep(500);
      return ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'].map((id) => ({
        id,
        name: id,
      }));
    });
    this.on('GET', '/providers/:id/voices', ([id]) => (id === 'fish' ? VOICES : []));
    this.on('DELETE', '/providers/:id/voices/:voice', () => undefined);
    this.on('POST', '/voices/speak', async () => {
      await sleep(500);
      return blob(toneWav(2.5), 'audio/wav');
    });
  }
}

const key = (value: string) => ({ hasKey: true, keyHint: value.slice(-4) });
