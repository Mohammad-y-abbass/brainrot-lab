import { AppError } from '../lib/errors';
import { findProviderType, providerTypes } from './catalog';
import { anthropicWire } from './llm/anthropic';
import { createLlmClient } from './llm/client';
import { geminiWire } from './llm/gemini';
import { openAiWire } from './llm/openai';
import type { ChatWire } from './llm/wire';
import { elevenLabsClient } from './tts/elevenlabs';
import { fishAudioClient } from './tts/fish-audio';
import type { AiRegistry, Connection, TtsClient } from './types';

const LLM_WIRES: Record<string, (connection: Connection) => ChatWire> = {
  anthropic: anthropicWire,
  gemini: geminiWire,
  openai: openAiWire,
  openrouter: openAiWire,
};

const TTS_CLIENTS: Record<string, (connection: Connection) => TtsClient> = {
  'fish-audio': fishAudioClient,
  elevenlabs: elevenLabsClient,
};

export const aiRegistry: AiRegistry = {
  types: providerTypes,

  llm(connection) {
    const { defaultModel } = findProviderType('llm', connection.type);
    const createWire = LLM_WIRES[connection.type];
    if (!createWire) throw unknownType(connection);
    return createLlmClient(createWire(connection), connection.model || defaultModel);
  },

  tts(connection) {
    const createClient = TTS_CLIENTS[connection.type];
    if (!createClient) throw unknownType(connection);
    return createClient(connection);
  },
};

const unknownType = ({ type }: Connection) =>
  new AppError('bad_request', `Unknown provider type "${type}".`);
