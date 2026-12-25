import type { MediaInfo, RenderOptions, RenderResult, Scene } from '../video/types';

/** Everything the services need from FFmpeg, as one seam so tests can replace it. */
export interface MediaEngine {
  probe(path: string): Promise<MediaInfo>;
  makePoster(videoPath: string, outPath: string): Promise<void>;
  /** Writes a clean mono MP3: silence trimmed, rumble removed, loudness evened, length capped. */
  prepareVoiceSample(inPath: string, outPath: string): Promise<void>;
  renderScene(scene: Scene, options: RenderOptions): Promise<RenderResult>;
  detect(): Promise<{ ok: boolean; version: string | null; encoders: string[] }>;
}

/** Separates a character from its background. */
export interface CutoutEngine {
  isTransparent(path: string): Promise<boolean>;
  removeBackground(
    input: { path: string; outPath: string; force: boolean },
    options?: { signal?: AbortSignal },
  ): Promise<void>;
}
