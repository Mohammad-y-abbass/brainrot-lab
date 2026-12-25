import { z } from 'zod';
import {
  type Asset,
  briefSchema,
  type Character,
  emotionSchema,
  MAX_CAST,
  MAX_LINE_LENGTH,
  projectPatchSchema,
  type Render,
  renderQualitySchema,
  type ScriptLine,
  videoSettingsSchema,
} from './domain';

/** Every non-2xx response has this body. `message` is safe to show to the user. */
export interface ApiErrorBody {
  error: {
    code:
      | 'bad_request'
      | 'validation'
      | 'unauthorized'
      | 'not_found'
      | 'conflict'
      | 'provider'
      | 'not_configured'
      | 'rate_limited'
      | 'internal';
    message: string;
    /** Field path to message, for validation errors. */
    fields?: Record<string, string>;
  };
}

export const appSettingsSchema = z.object({
  /** Provider ids used when a request does not name one. */
  defaultLlmId: z.string().nullable().default(null),
  defaultTtsId: z.string().nullable().default(null),
  /** Starting point for new projects. */
  video: videoSettingsSchema.prefault({}),
  defaultQuality: renderQualitySchema.default('standard'),
  language: z.string().min(2).max(40).default('English'),
  /** Extra instructions added to every script request. */
  houseStyle: z.string().max(4000).default(''),
  temperature: z.number().min(0).max(2).default(0.9),
  concurrentRenders: z.number().int().min(1).max(4).default(1),
  /** Days to keep finished videos. 0 keeps them forever. */
  keepRendersDays: z.number().int().min(0).max(365).default(0),
  hardwareEncoding: z.enum(['off', 'auto', 'nvenc', 'qsv', 'vaapi', 'videotoolbox']).default('off'),
});
export type AppSettings = z.infer<typeof appSettingsSchema>;

export const createProjectSchema = projectPatchSchema;
export type CreateProjectBody = z.input<typeof createProjectSchema>;

export const generateScriptSchema = z.object({
  brief: briefSchema,
  /** Characters the AI may use. Empty lets it choose from the whole library. */
  cast: z.array(z.string()).max(MAX_CAST).default([]),
  providerId: z.string().optional(),
  model: z.string().optional(),
});
export type GenerateScriptBody = z.input<typeof generateScriptSchema>;
export interface GenerateScriptResult {
  title: string;
  cast: string[];
  lines: ScriptLine[];
}

export const LINE_ACTIONS = ['rewrite', 'funnier', 'shorter', 'longer', 'punchier'] as const;
export const rewriteLineSchema = z.object({
  lineId: z.string(),
  action: z.enum(LINE_ACTIONS).default('rewrite'),
  instruction: z.string().max(500).default(''),
});
export type RewriteLineBody = z.input<typeof rewriteLineSchema>;

export const continueScriptSchema = z.object({
  /** Insert after this line. Null appends to the end. */
  afterLineId: z.string().nullable().default(null),
  count: z.number().int().min(1).max(10).default(3),
  instruction: z.string().max(500).default(''),
});
export type ContinueScriptBody = z.input<typeof continueScriptSchema>;

export const translateSchema = z.object({ language: z.string().trim().min(2).max(40) });

export const createRenderSchema = z.object({ quality: renderQualitySchema.optional() });

export const batchSchema = z.object({
  ideas: z.array(z.string().trim().min(3).max(4000)).min(1).max(20),
  brief: briefSchema.omit({ idea: true }).prefault({}),
  cast: z.array(z.string()).max(MAX_CAST).default([]),
  /** Queue a render as soon as each script is written. */
  render: z.boolean().default(false),
  quality: renderQualitySchema.optional(),
});
export type BatchBody = z.input<typeof batchSchema>;
export interface BatchResult {
  items: {
    idea: string;
    projectId: string | null;
    renderId: string | null;
    error: string | null;
  }[];
}

/** Erases an even backdrop connected to the edges of the picture. */
export const removeBackgroundSchema = z.object({
  /** Tries even when the backdrop doesn't look even enough for a clean result. */
  force: z.boolean().default(false),
});

export const cloneCharacterVoiceSchema = z.object({
  /** Defaults to the voice provider chosen in the settings. */
  providerId: z.string().optional(),
});

export const speakSchema = z.object({
  providerId: z.string(),
  voiceId: z.string(),
  text: z.string().trim().min(1).max(MAX_LINE_LENGTH),
  speed: z.number().min(0.5).max(2).default(1),
  emotion: emotionSchema.default('neutral'),
});
export type SpeakBody = z.input<typeof speakSchema>;

export interface SystemStatus {
  version: string;
  ffmpeg: { ok: boolean; version: string | null };
  encoders: string[];
  storageBytes: number;
  auth: { enabled: boolean; authenticated: boolean };
  /** What a first-time user still has to set up. */
  setup: {
    llm: boolean;
    tts: boolean;
    characters: number;
    /** Characters with a voice, or a sample waiting to be cloned. */
    voicedCharacters: number;
    backgrounds: number;
  };
}

/** Payloads on GET /api/events (server-sent events, event name = `type`). */
export type ServerEvent =
  | { type: 'render'; render: Render }
  | { type: 'render-deleted'; id: string }
  /** Something in one of these lists was deleted. */
  | { type: 'removed'; from: 'projects' | 'characters' | 'assets' }
  | { type: 'character'; character: Character }
  /** A built-in asset finished generating, or an upload was added or renamed. */
  | { type: 'asset'; asset: Asset };

/**
 * REST surface. All paths are under /api, all bodies JSON unless noted.
 *
 * GET    /status                        SystemStatus (public)
 * POST   /auth/login                    { password }            -> 204, sets cookie
 * POST   /auth/logout                                           -> 204
 *
 * GET    /projects                      ProjectSummary[]
 * POST   /projects                      CreateProjectBody       -> 201 Project
 * GET    /projects/:id                  Project
 * PATCH  /projects/:id                  ProjectPatch            -> Project
 * DELETE /projects/:id                                          -> 204
 * POST   /projects/:id/duplicate                                -> 201 Project
 * POST   /projects/:id/lines/rewrite    RewriteLineBody         -> ScriptLine   (not saved)
 * POST   /projects/:id/lines/continue   ContinueScriptBody      -> ScriptLine[] (not saved)
 * POST   /projects/:id/translate        { language }            -> 201 Project  (a copy)
 * POST   /projects/:id/publish-kit                              -> PublishKit   (saved)
 * POST   /projects/:id/renders          { quality? }            -> 201 Render
 * POST   /scripts/generate              GenerateScriptBody      -> GenerateScriptResult
 * POST   /batch                         BatchBody               -> BatchResult
 *
 * GET    /renders                       Render[]
 * GET    /renders/:id                   Render
 * POST   /renders/:id/cancel                                    -> Render
 * POST   /renders/:id/retry                                     -> 201 Render
 * DELETE /renders/:id                                           -> 204
 * GET    /renders/:id/{video,poster,srt,vtt}   files; ?download=1 forces a download
 *
 * GET    /characters                    Character[]
 * POST   /characters                    CharacterInput          -> 201 Character
 * PATCH  /characters/:id                Partial<CharacterInput> -> Character
 * DELETE /characters/:id                                        -> 204
 * POST   /characters/:id/voice          { providerId? }         -> Character  (clones its voice sample)
 *
 * GET    /assets?kind=                  Asset[]
 * POST   /assets?kind=&name=            multipart, field "file" -> 201 Asset
 * PATCH  /assets/:id                    { name }                -> Asset
 * DELETE /assets/:id                                            -> 204
 * POST   /assets/:id/remove-background  { method? }             -> 201 Asset  (a new, trimmed PNG; the original stays)
 * GET    /assets/:id/{file,poster}      files, range requests supported
 *
 * GET    /providers/types               ProviderType[]
 * GET    /providers                     ProviderConfig[]
 * POST   /providers                     ProviderInput           -> 201 ProviderConfig
 * PATCH  /providers/:id                 Partial<ProviderInput>  -> ProviderConfig
 * DELETE /providers/:id                                         -> 204
 * POST   /providers/:id/test                                    -> ProviderTestResult
 * GET    /providers/:id/models                                  -> ModelInfo[]
 * GET    /providers/:id/voices                                  -> VoiceInfo[]
 * DELETE /providers/:id/voices/:voiceId                         -> 204
 * POST   /voices/speak                  SpeakBody               -> audio bytes
 *
 * GET    /settings                      AppSettings
 * PATCH  /settings                      Partial<AppSettings>    -> AppSettings
 * GET    /events                        SSE of ServerEvent
 */
export const API_PREFIX = '/api';
