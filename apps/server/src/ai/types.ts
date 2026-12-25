import type { Emotion, ModelInfo, ProviderType, VoiceInfo } from '@brainrot-lab/shared';
import type { z } from 'zod';

/** A configured provider with its decrypted key. Never log or serialise this. */
export interface Connection {
  type: string;
  /** Shown in error messages. */
  name: string;
  apiKey: string;
  model: string | null;
  /** Replaces the address of the service, so tests can stand in for it. */
  baseUrl?: string;
}

export interface CallOptions {
  signal?: AbortSignal;
}

export interface GenerateObjectInput<T> {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  /** Short snake_case name for the schema, required by some APIs. */
  schemaName: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface LlmClient {
  /** Validates against the schema, repairing or retrying once before failing. */
  generateObject<T>(input: GenerateObjectInput<T>, options?: CallOptions): Promise<T>;
  listModels(options?: CallOptions): Promise<ModelInfo[]>;
  /** Cheapest call that proves the address, key and model work. Throws AppError if not. */
  test(options?: CallOptions): Promise<string>;
}

export interface SynthesizeInput {
  text: string;
  voiceId: string;
  speed: number;
  emotion: Emotion;
}

export interface SynthesizedAudio {
  data: Uint8Array;
  format: 'mp3' | 'wav' | 'ogg';
}

export interface CloneInput {
  name: string;
  description?: string;
  file: Uint8Array;
  filename: string;
  mime: string;
}

export interface TtsClient {
  synthesize(input: SynthesizeInput, options?: CallOptions): Promise<SynthesizedAudio>;
  listVoices(options?: CallOptions): Promise<VoiceInfo[]>;
  test(options?: CallOptions): Promise<string>;
  /** Makes a voice from a sample. */
  cloneVoice(input: CloneInput, options?: CallOptions): Promise<VoiceInfo>;
  deleteVoice?(voiceId: string, options?: CallOptions): Promise<void>;
  listModels?(options?: CallOptions): Promise<ModelInfo[]>;
}

export interface AiRegistry {
  types: ProviderType[];
  llm(connection: Connection): LlmClient;
  tts(connection: Connection): TtsClient;
}
