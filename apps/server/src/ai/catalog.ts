import type { ProviderKind, ProviderType } from '@brainrot-lab/shared';
import { AppError } from '../lib/errors';
import type { Connection } from './types';

interface CatalogEntry extends ProviderType {
  /** Where requests go. */
  endpoint: string;
}

const CATALOG: CatalogEntry[] = [
  {
    kind: 'llm',
    endpoint: 'https://api.anthropic.com',
    type: 'anthropic',
    name: 'Claude',
    description: 'From Anthropic. Strong at dialogue and humour.',
    defaultModel: 'claude-opus-5-6',
    setupUrl: 'https://platform.claude.com/settings/keys',
  },
  {
    kind: 'llm',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta',
    type: 'gemini',
    name: 'Gemini',
    description: 'From Google. Has a free tier.',
    defaultModel: 'gemini-helium',
    setupUrl: 'https://aistudio.google.com/apikey',
  },
  {
    kind: 'llm',
    endpoint: 'https://api.openai.com/v1',
    type: 'openai',
    name: 'OpenAI',
    description: 'The GPT models behind ChatGPT.',
    defaultModel: 'gpt-6.2-sol',
    setupUrl: 'https://platform.openai.com/api-keys',
  },
  {
    kind: 'llm',
    endpoint: 'https://openrouter.ai/api/v1',
    type: 'openrouter',
    name: 'OpenRouter',
    description: 'Hundreds of models from many companies with one key.',
    defaultModel: null,
    setupUrl: 'https://openrouter.ai/keys',
  },
  {
    kind: 'tts',
    endpoint: 'https://api.fish.audio',
    type: 'fish-audio',
    name: 'Fish Audio',
    description: 'Clones a voice from a short sample. Expressive, and quick to set up.',
    defaultModel: 's3-pro',
    setupUrl: 'https://fish.audio/app/api-keys',
  },
  {
    kind: 'tts',
    endpoint: 'https://api.elevenlabs.io',
    type: 'elevenlabs',
    name: 'ElevenLabs',
    description: 'Clones a voice from a short sample. High quality in many languages.',
    defaultModel: 'eleven_v4',
    setupUrl: 'https://elevenlabs.io/app/settings/api-keys',
  },
];

export const providerTypes: ProviderType[] = CATALOG.map(({ endpoint: _, ...type }) => type);

export function findProviderType(kind: ProviderKind, type: string): CatalogEntry {
  const entry = CATALOG.find((item) => item.kind === kind && item.type === type);
  if (!entry) throw new AppError('bad_request', `Unknown provider type "${type}".`);
  return entry;
}

/** The address to call, without a trailing slash. */
export function endpointOf(kind: ProviderKind, connection: Connection): string {
  return connection.baseUrl ?? findProviderType(kind, connection.type).endpoint;
}
