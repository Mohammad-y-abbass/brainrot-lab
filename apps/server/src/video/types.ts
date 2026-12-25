import type {
  AppSettings,
  Position,
  RenderQuality,
  VideoSettings,
  WordTiming,
} from '@brainrot-lab/shared';

export interface SceneCharacter {
  id: string;
  imagePath: string;
  /** Mouth-open variant. */
  talkingImagePath: string | null;
  position: Position;
  scale: number;
}

export interface SceneLine {
  characterId: string;
  text: string;
  emphasis: boolean;
  audioPath: string;
  /** Seconds. */
  duration: number;
  /** Relative to the start of the clip. */
  words: WordTiming[];
}

export interface Scene {
  settings: VideoSettings;
  quality: RenderQuality;
  characters: SceneCharacter[];
  lines: SceneLine[];
  background: { path: string; duration: number };
  /** Seeds the random background start, so a retry gives the same video. */
  seed: string;
}

export interface RenderOptions {
  /** Existing empty folder. The engine writes video.mp4, poster.jpg, captions.srt and captions.vtt. */
  outDir: string;
  hardwareEncoding: AppSettings['hardwareEncoding'];
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

export interface RenderResult {
  videoPath: string;
  posterPath: string;
  srtPath: string;
  vttPath: string;
  duration: number;
}

export interface MediaInfo {
  duration: number | null;
  width: number | null;
  height: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
}
