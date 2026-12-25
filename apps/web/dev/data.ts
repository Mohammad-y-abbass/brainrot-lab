import {
  type AppSettings,
  type Asset,
  appSettingsSchema,
  type Brief,
  briefSchema,
  type Character,
  type Project,
  type ProviderConfig,
  type ProviderType,
  type Render,
  type ScriptLine,
  scriptLineSchema,
  videoSettingsSchema,
} from '@brainrot-lab/shared';

export interface MockState {
  settings: AppSettings;
  projects: Project[];
  renders: Render[];
  characters: Character[];
  assets: Asset[];
  providers: ProviderConfig[];
}

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter}`;
}

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

function character(
  id: string,
  name: string,
  color: string,
  position: Character['position'],
  extra: Partial<Character> = {},
): Character {
  return {
    id,
    name,
    position,
    persona: '',
    scale: 1,
    imageAssetId: `img-${id}`,
    talkingImageAssetId: null,
    voice: null,
    voiceSampleAssetId: null,
    imageUrl: `/api/mock/figure/${color.slice(1)}.svg`,
    talkingImageUrl: null,
    voiceSampleUrl: null,
    createdAt: minutesAgo(9000),
    updatedAt: minutesAgo(9000),
    ...extra,
  };
}

const CHARACTERS: Character[] = [
  character('marcus', 'Marcus', '#7856D6', 'left', {
    persona: 'Explains everything with great confidence and very few facts.',
    voice: { providerId: 'fish', voiceId: 'clone-1', label: 'Marcus', speed: 1 },
    voiceSampleAssetId: 'sample-marcus',
    voiceSampleUrl: '/api/assets/sample-marcus/file',
  }),
  character('dana', 'Dana', '#E5484D', 'right', {
    persona: 'Asks the question everyone is thinking. Short, loud sentences.',
    voice: { providerId: 'fish', voiceId: 'clone-2', label: 'Dana', speed: 1.1 },
    voiceSampleAssetId: 'sample-dana',
    voiceSampleUrl: '/api/assets/sample-dana/file',
  }),
  character('coach', 'Coach Ray', '#17A673', 'center', {
    persona: 'Treats every small problem like a cup final.',
    voiceSampleAssetId: 'sample-coach',
    voiceSampleUrl: '/api/assets/sample-coach/file',
  }),
  character('grandma', 'Grandma Josephine', '#F2762E', 'left', {
    voice: { providerId: 'elevenlabs', voiceId: 'clone-3', label: 'Grandma', speed: 1 },
    voiceSampleAssetId: 'sample-grandma',
    voiceSampleUrl: '/api/assets/sample-grandma/file',
  }),
  character('priya', 'Priya', '#0FA3B1', 'right'),
];

function asset(kind: Asset['kind'], id: string, name: string, extra: Partial<Asset> = {}): Asset {
  return {
    id,
    kind,
    name,
    mime: 'audio/wav',
    size: 1_840_000,
    duration: 42,
    width: null,
    height: null,
    url: `/api/assets/${id}/file`,
    posterUrl: null,
    transparent: null,
    createdAt: minutesAgo(8000),
    ...extra,
  };
}

function background(index: number, name: string): Asset {
  return asset('background', `bg-${index}`, name, {
    mime: 'video/mp4',
    size: 14_200_000 + index * 3_100_000,
    duration: 60 + index * 15,
    width: 1080,
    height: 1920,
    posterUrl: `/api/mock/scene/${index}.svg`,
  });
}

function image({ id, name, imageUrl }: Character): Asset {
  return asset('image', `img-${id}`, name, {
    mime: 'image/svg+xml',
    duration: null,
    width: 800,
    height: 1000,
    size: 92_000,
    transparent: true,
    url: imageUrl ?? '',
  });
}

const ASSETS: Asset[] = [
  background(3, 'Parkour run, night map, take 2'),
  background(4, 'Kart race'),
  ...CHARACTERS.map(image),
];

export function line(
  characterId: string,
  text: string,
  extra: Partial<Pick<ScriptLine, 'emotion' | 'emphasis'>> = {},
): ScriptLine {
  return scriptLineSchema.parse({ id: newId('line'), characterId, text, ...extra });
}

export function project(title: string, extra: Partial<Project> = {}): Project {
  return {
    id: newId('prj'),
    title,
    brief: briefSchema.parse({}),
    cast: ['marcus', 'dana'],
    lines: [],
    video: videoSettingsSchema.parse({}),
    publishKit: null,
    createdAt: minutesAgo(3000),
    updatedAt: minutesAgo(3000),
    ...extra,
  };
}

export function render(from: Project, extra: Partial<Render> = {}): Render {
  const id = extra.id ?? newId('rnd');
  const done = (extra.status ?? 'completed') === 'completed';
  const file = (name: string) => (done ? `/api/renders/${id}/${name}` : null);
  return {
    id,
    projectId: from.id,
    projectTitle: from.title,
    quality: 'standard',
    format: from.video.format,
    status: 'completed',
    stage: 'done',
    progress: 1,
    message: '',
    error: null,
    duration: done ? 38.4 : null,
    size: done ? 18_400_000 : null,
    videoUrl: file('video'),
    posterUrl: file('poster'),
    srtUrl: file('srt'),
    vttUrl: file('vtt'),
    createdAt: from.updatedAt,
    finishedAt: done ? from.updatedAt : null,
    ...extra,
  };
}

const brief = (idea: string, extra: Partial<Brief> = {}) => briefSchema.parse({ idea, ...extra });

function seedProjects(): Project[] {
  return [
    project('Is a hot dog a sandwich?', {
      id: 'demo',
      brief: brief('Whether a hot dog is a sandwich', { duration: 30 }),
      cast: ['marcus', 'dana', 'coach'],
      updatedAt: minutesAgo(4),
      lines: [
        line('dana', 'Stop everything. Is a hot dog a sandwich?', { emotion: 'excited' }),
        line('marcus', 'Structurally, yes. Bread, filling, bread. The case is closed.'),
        line('dana', 'But the bread is connected! It’s one bread!', { emotion: 'surprised' }),
        line('marcus', 'So is a book, and yet you turn pages.', { emotion: 'sarcastic' }),
        line('coach', 'My cousin was next to a hot dog stand. Nobody watered him either.', {
          emotion: 'sad',
        }),
        line('dana', 'Then cereal is soup.', { emphasis: true }),
        line('marcus', 'I need to sit down.', { emotion: 'whisper' }),
      ],
    }),
    project('Why the sky is blue', {
      updatedAt: minutesAgo(95),
      lines: [line('marcus', 'Light scatters.'), line('dana', 'Like my thoughts!')],
    }),
    project('Pirate explains cryptocurrency', {
      cast: ['grandma', 'marcus'],
      updatedAt: minutesAgo(60 * 26),
      lines: [line('grandma', 'So it’s treasure you can’t hold.')],
    }),
    project('The night shift worker who kept getting the same phone call', {
      cast: ['coach'],
      updatedAt: minutesAgo(60 * 50),
    }),
    project('How compound interest works', {
      cast: ['grandma', 'marcus'],
      updatedAt: minutesAgo(60 * 24 * 12),
      lines: [line('grandma', 'Money makes money, dear.')],
    }),
  ];
}

export const PROVIDER_TYPES: ProviderType[] = [
  type('llm', 'anthropic', 'Claude', 'From Anthropic. Strong at dialogue and humour.'),
  type('llm', 'gemini', 'Gemini', 'From Google. Has a free tier.'),
  type('llm', 'openai', 'OpenAI', 'The GPT models behind ChatGPT.'),
  type('llm', 'openrouter', 'OpenRouter', 'Hundreds of models with one key.'),
  type('tts', 'fish-audio', 'Fish Audio', 'Clones a voice from a short sample.'),
  type('tts', 'elevenlabs', 'ElevenLabs', 'Clones a voice from a short sample.'),
];

function type(
  kind: ProviderType['kind'],
  key: string,
  name: string,
  description: string,
): ProviderType {
  return {
    kind,
    type: key,
    name,
    description,
    defaultModel: `${key}-default`,
    setupUrl: 'https://example.com/setup',
  };
}

export function provider(input: Partial<ProviderConfig> & Pick<ProviderConfig, 'kind' | 'type'>) {
  const config: ProviderConfig = {
    id: newId('prv'),
    name: input.type,
    model: null,
    enabled: true,
    hasKey: false,
    keyHint: null,
    createdAt: minutesAgo(5000),
    updatedAt: minutesAgo(5000),
    ...input,
  };
  return config;
}

export function emptyState(): MockState {
  return {
    settings: appSettingsSchema.parse({}),
    projects: [],
    renders: [],
    characters: [],
    assets: [],
    providers: [],
  };
}

export function fullState(): MockState {
  const projects = seedProjects();
  const [, sky, pirate, night, interest] = projects;
  const renders: Render[] = [];
  if (sky) renders.push(render(sky));
  if (pirate) {
    renders.push(
      render(pirate, {
        status: 'failed',
        stage: 'voices',
        progress: 0.2,
        error: 'Fish Audio is out of credit. Top up your account or choose another voice.',
      }),
    );
  }
  if (night) renders.push(render(night, { quality: 'high' }));
  if (interest) renders.push(render(interest, { quality: 'draft', size: 4_200_000 }));
  return {
    ...emptyState(),
    settings: appSettingsSchema.parse({ defaultLlmId: 'claude', defaultTtsId: 'fish' }),
    projects,
    renders,
    characters: CHARACTERS,
    assets: ASSETS,
    providers: [
      provider({
        id: 'claude',
        kind: 'llm',
        type: 'anthropic',
        name: 'Claude',
        model: 'claude-opus-5-6',
        hasKey: true,
        keyHint: 'x9Qa',
      }),
      provider({
        id: 'openrouter',
        kind: 'llm',
        type: 'openrouter',
        name: 'OpenRouter',
        hasKey: true,
        enabled: false,
      }),
      provider({
        id: 'elevenlabs',
        kind: 'tts',
        type: 'elevenlabs',
        name: 'ElevenLabs',
        hasKey: true,
        enabled: false,
      }),
      provider({
        id: 'fish',
        kind: 'tts',
        type: 'fish-audio',
        name: 'Fish Audio',
        model: 's3-pro',
        hasKey: true,
        keyHint: '77fd',
      }),
    ],
  };
}
