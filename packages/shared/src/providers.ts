import { z } from 'zod';

export const providerKindSchema = z.enum(['llm', 'tts']);
export type ProviderKind = z.infer<typeof providerKindSchema>;

/**
 * Static description of a provider type the app knows how to talk to.
 * The server owns the catalog; the settings page is generated from it.
 */
export interface ProviderType {
  /** Stable key, e.g. "openai". */
  type: string;
  kind: ProviderKind;
  name: string;
  description: string;
  /** Null when the user has to choose one. */
  defaultModel: string | null;
  /** Where to get a key. */
  setupUrl: string;
}

export const providerInputSchema = z.object({
  kind: providerKindSchema,
  type: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  /** Omit to leave the stored key unchanged. */
  apiKey: z.string().trim().min(1).max(500).optional(),
  model: z.string().trim().max(200).nullable().default(null),
  enabled: z.boolean().default(true),
});
export type ProviderInput = z.infer<typeof providerInputSchema>;

/** A provider the user has configured. The key itself never leaves the server. */
export interface ProviderConfig {
  id: string;
  kind: ProviderKind;
  type: string;
  name: string;
  model: string | null;
  enabled: boolean;
  hasKey: boolean;
  /** Last four characters, for recognition only. */
  keyHint: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

export interface ModelInfo {
  id: string;
  name: string;
}

export interface VoiceInfo {
  id: string;
  name: string;
  language: string | null;
  description: string | null;
  previewUrl: string | null;
  cloned: boolean;
}
