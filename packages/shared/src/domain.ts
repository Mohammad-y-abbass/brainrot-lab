import { z } from 'zod';

/** Output frame formats. Pixel sizes are for a full-quality render. */
export const FORMATS = {
  vertical: { width: 1080, height: 1920, label: 'Vertical', ratio: '9:16' },
  square: { width: 1080, height: 1080, label: 'Square', ratio: '1:1' },
  wide: { width: 1920, height: 1080, label: 'Wide', ratio: '16:9' },
} as const;
export const formatSchema = z.enum(['vertical', 'square', 'wide']);
export type Format = z.infer<typeof formatSchema>;

export const captionStyleSchema = z.enum([
  'highlight', // word group, active word in the accent colour
  'karaoke', // colour sweeps through each word as it is spoken
  'pop', // one big word at a time, scales in
  'boxed', // active word sits on a solid accent box
  'comic', // tilted comic lettering
  'minimal', // sentence case, no per-word effect
  'none',
]);
export type CaptionStyle = z.infer<typeof captionStyleSchema>;

export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #FFC629');

export const captionSettingsSchema = z.object({
  style: captionStyleSchema.default('highlight'),
  position: z.enum(['top', 'middle', 'bottom']).default('middle'),
  accent: hexColorSchema.default('#FFC629'),
  scale: z.number().min(0.6).max(1.6).default(1),
  wordsPerGroup: z.number().int().min(1).max(7).default(3),
  uppercase: z.boolean().default(true),
});
export type CaptionSettings = z.infer<typeof captionSettingsSchema>;

export const effectSettingsSchema = z.object({
  /** Quick zoom-in on the opening line and on lines marked with emphasis. */
  punchZoom: z.boolean().default(true),
  /** Short shake on lines marked with emphasis. */
  shake: z.boolean().default(true),
  vignette: z.boolean().default(false),
  /** Characters bob and swap mouth shapes while they talk. */
  talkingMotion: z.boolean().default(true),
  progressBar: z.boolean().default(false),
});
export type EffectSettings = z.infer<typeof effectSettingsSchema>;

export const videoSettingsSchema = z.object({
  format: formatSchema.default('vertical'),
  /** Null picks the newest background. */
  backgroundId: z.string().nullable().default(null),
  /** Start the background at a random point so repeat videos look different. */
  randomBackgroundStart: z.boolean().default(true),
  captions: captionSettingsSchema.prefault({}),
  effects: effectSettingsSchema.prefault({}),
  /** Silence between lines, in seconds. */
  lineGap: z.number().min(0).max(2).default(0.15),
});
export type VideoSettings = z.infer<typeof videoSettingsSchema>;

export const emotionSchema = z.enum([
  'neutral',
  'happy',
  'excited',
  'angry',
  'sad',
  'surprised',
  'sarcastic',
  'whisper',
]);
export type Emotion = z.infer<typeof emotionSchema>;

export const MAX_LINE_LENGTH = 600;
export const MAX_LINES = 80;
export const MAX_CAST = 8;

export const scriptLineSchema = z.object({
  id: z.string().min(1),
  characterId: z.string(),
  text: z.string().max(MAX_LINE_LENGTH),
  emotion: emotionSchema.default('neutral'),
  /** Punchline: triggers zoom and shake when those are on. */
  emphasis: z.boolean().default(false),
});
export type ScriptLine = z.infer<typeof scriptLineSchema>;

export const positionSchema = z.enum(['left', 'center', 'right']);
export type Position = z.infer<typeof positionSchema>;

/** Points at one voice of one configured text-to-speech provider. */
export const voiceRefSchema = z.object({
  providerId: z.string(),
  voiceId: z.string(),
  label: z.string().default(''),
  speed: z.number().min(0.5).max(2).default(1),
});
export type VoiceRef = z.infer<typeof voiceRefSchema>;

export const characterInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  /** How they talk and what they care about. Sent to the script model. */
  persona: z.string().max(1000).default(''),
  position: positionSchema.default('left'),
  scale: z.number().min(0.4).max(1.6).default(1),
  imageAssetId: z.string().nullable().default(null),
  /** Optional mouth-open image, swapped in while talking. */
  talkingImageAssetId: z.string().nullable().default(null),
  voice: voiceRefSchema.nullable().default(null),
  /**
   * Recording this character should sound like. With a sample and no voice yet,
   * the sample is cloned on request, or automatically before the first render.
   */
  voiceSampleAssetId: z.string().nullable().default(null),
});
export type CharacterInput = z.infer<typeof characterInputSchema>;

export interface Character extends CharacterInput {
  id: string;
  imageUrl: string | null;
  talkingImageUrl: string | null;
  voiceSampleUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export const assetKindSchema = z.enum(['background', 'image', 'voice-sample']);
export type AssetKind = z.infer<typeof assetKindSchema>;

export interface Asset {
  id: string;
  kind: AssetKind;
  name: string;
  mime: string;
  size: number;
  /** Seconds, for audio and video. */
  duration: number | null;
  width: number | null;
  height: number | null;
  /** Images only: whether the background is already see-through. */
  transparent: boolean | null;
  url: string;
  /** Still frame for video assets. */
  posterUrl: string | null;
  createdAt: string;
}

export const toneSchema = z.enum([
  'funny',
  'educational',
  'dramatic',
  'sarcastic',
  'wholesome',
  'debate',
  'storytime',
]);
export type Tone = z.infer<typeof toneSchema>;

/** What the user asked the AI for. Kept on the project so it can be re-run. */
export const briefSchema = z.object({
  idea: z.string().trim().max(4000).default(''),
  tone: toneSchema.default('funny'),
  /** Target length in seconds. */
  duration: z.number().int().min(10).max(180).default(45),
  language: z.string().trim().min(2).max(40).default('English'),
  /** Extra source text to base the script on (article, notes, thread). */
  source: z.string().max(40_000).default(''),
});
export type Brief = z.infer<typeof briefSchema>;

export interface PublishKit {
  titles: string[];
  description: string;
  hashtags: string[];
}

export const publishKitSchema = z.object({
  titles: z.array(z.string()).min(1).max(8),
  description: z.string(),
  hashtags: z.array(z.string()).max(30),
}) satisfies z.ZodType<PublishKit>;

export const projectPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(140),
    brief: briefSchema,
    cast: z.array(z.string()).max(MAX_CAST),
    lines: z.array(scriptLineSchema).max(MAX_LINES),
    video: videoSettingsSchema,
    publishKit: publishKitSchema.nullable(),
  })
  .partial();
export type ProjectPatch = z.infer<typeof projectPatchSchema>;

export interface Project {
  id: string;
  title: string;
  brief: Brief;
  /** Character ids available to this project. */
  cast: string[];
  lines: ScriptLine[];
  video: VideoSettings;
  publishKit: PublishKit | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  title: string;
  lineCount: number;
  cast: string[];
  format: Format;
  latestRender: Render | null;
  updatedAt: string;
}

export const renderQualitySchema = z.enum(['draft', 'standard', 'high']);
export type RenderQuality = z.infer<typeof renderQualitySchema>;

export const RENDER_STAGES = ['queued', 'voices', 'video', 'done'] as const;
export type RenderStage = (typeof RENDER_STAGES)[number];

export type RenderStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface Render {
  id: string;
  projectId: string;
  projectTitle: string;
  quality: RenderQuality;
  format: Format;
  status: RenderStatus;
  stage: RenderStage;
  /** 0 to 1. */
  progress: number;
  message: string;
  error: string | null;
  /** Seconds. */
  duration: number | null;
  size: number | null;
  videoUrl: string | null;
  posterUrl: string | null;
  srtUrl: string | null;
  vttUrl: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface WordTiming {
  word: string;
  /** Seconds. */
  start: number;
  end: number;
}
