import fs from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Project, Render, RenderQuality, RenderStage, ScriptLine } from '@brainrot-lab/shared';
import type { Collection } from '../db/collection';
import { mapLimit } from '../lib/concurrency';
import { AppError, errorMessage, notFound } from '../lib/errors';
import { newId, now } from '../lib/id';
import type { Scene } from '../video/types';
import { estimateWordTimings } from '../video/wordTimings';
import type { AssetRecord, AssetService } from './assets';
import type { CharacterService } from './characters';
import type { EventBus } from './events';
import type { MediaEngine } from './media';
import type { ProjectService } from './projects';
import type { ProviderService } from './providers';
import type { SettingsService } from './settings';
import type { SpeechService } from './speech';

export interface RenderRecord extends Omit<Render, 'videoUrl' | 'posterUrl' | 'srtUrl' | 'vttUrl'> {
  /** The project as it was when the render was queued. */
  project: Project;
  /** Times a server process has picked this up, to stop a crash loop. */
  attempts: number;
}

export const RENDER_FILES = {
  video: 'video.mp4',
  poster: 'poster.jpg',
  srt: 'captions.srt',
  vtt: 'captions.vtt',
} as const;

const DAY_MS = 86_400_000;
const PROGRESS_INTERVAL_MS = 250;
/** Voice services limit how many requests may run at once. */
const PARALLEL_LINES = 3;
/** Share of the progress bar that is complete when each stage begins. */
const STAGE_START = { queued: 0, voices: 0.02, video: 0.45, done: 1 } as const;

interface Dependencies {
  records: Collection<RenderRecord>;
  dir: string;
  projects: ProjectService;
  characters: CharacterService;
  assets: AssetService;
  providers: ProviderService;
  settings: SettingsService;
  speech: SpeechService;
  media: MediaEngine;
  events: EventBus;
  log: (error: unknown, message: string) => void;
}

export class RenderService {
  private readonly running = new Map<string, { abort: AbortController; done: Promise<void> }>();
  private stopping = false;

  constructor(private readonly deps: Dependencies) {
    fs.mkdirSync(deps.dir, { recursive: true });
  }

  list(): Render[] {
    return this.deps.records.list().map(toPublic);
  }

  latestByProject(): Map<string, Render> {
    const latest = new Map<string, Render>();
    for (const render of this.list()) {
      if (!latest.has(render.projectId)) latest.set(render.projectId, render);
    }
    return latest;
  }

  get(id: string): Render {
    return toPublic(this.record(id));
  }

  fileOf(id: string, file: keyof typeof RENDER_FILES): { path: string; title: string } {
    const record = this.record(id);
    if (record.status !== 'completed') throw notFound('Video');
    return { path: path.join(this.deps.dir, id, RENDER_FILES[file]), title: record.projectTitle };
  }

  create(project: Project, quality?: RenderQuality): Render {
    const lines = project.lines.filter((line) => line.text.trim());
    if (lines.length === 0) throw new AppError('validation', 'Write at least one line first.');
    const known = new Set(this.deps.characters.list().map((character) => character.id));
    const orphan = lines.findIndex((line) => !known.has(line.characterId));
    if (orphan >= 0) {
      throw new AppError('validation', `Choose who says line ${orphan + 1}.`);
    }
    this.background(project.video.backgroundId);
    this.deps.providers.resolve('tts');
    this.deps.characters.checkVoices([...new Set(lines.map((line) => line.characterId))]);
    const record: RenderRecord = {
      id: newId('rnd'),
      projectId: project.id,
      projectTitle: project.title,
      quality: quality ?? this.deps.settings.get().defaultQuality,
      format: project.video.format,
      status: 'queued',
      stage: 'queued',
      progress: 0,
      message: 'Waiting to start',
      error: null,
      duration: null,
      size: null,
      createdAt: now(),
      finishedAt: null,
      project: { ...project, lines },
      attempts: 0,
    };
    const render = this.save(record);
    this.pump();
    return render;
  }

  retry(id: string): Render {
    const record = this.record(id);
    // Prefer the current script: people usually retry after fixing something.
    const project = this.deps.projects.find(record.projectId) ?? record.project;
    return this.create(project, record.quality);
  }

  async cancel(id: string): Promise<Render> {
    const record = this.record(id);
    if (record.status === 'queued') return this.finish(record, 'cancelled', 'Cancelled');
    const job = this.running.get(id);
    job?.abort.abort();
    await job?.done;
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    await this.cancel(id);
    this.deps.records.remove(id);
    await rm(path.join(this.deps.dir, id), { recursive: true, force: true });
    this.deps.events.publish({ type: 'render-deleted', id });
  }

  /** Puts work that was cut off by a restart back in the queue. */
  start(): void {
    for (const record of this.deps.records.list()) {
      if (record.status !== 'running') continue;
      if (record.attempts >= 2) {
        this.finish(
          record,
          'failed',
          'Failed',
          'The server stopped twice while making this video.',
        );
      } else {
        this.save(waiting(record));
      }
    }
    this.pump();
  }

  /** Interrupts running work and queues it again, for the next start(). */
  async stop(): Promise<void> {
    this.stopping = true;
    const jobs = [...this.running.values()];
    for (const job of jobs) job.abort.abort();
    await Promise.all(jobs.map((job) => job.done));
  }

  async prune(): Promise<void> {
    const { keepRendersDays } = this.deps.settings.get();
    if (keepRendersDays === 0) return;
    const cutoff = Date.now() - keepRendersDays * DAY_MS;
    for (const { id, finishedAt } of this.list()) {
      if (finishedAt && Date.parse(finishedAt) < cutoff) await this.remove(id);
    }
  }

  /** Starts as many queued renders as the settings allow. */
  pump(): void {
    if (this.stopping) return;
    const free = this.deps.settings.get().concurrentRenders - this.running.size;
    if (free <= 0) return;
    const waiting = this.deps.records.list().filter((record) => record.status === 'queued');
    for (const record of waiting.reverse().slice(0, free)) {
      const abort = new AbortController();
      const done = this.run(record, abort.signal).finally(() => {
        this.running.delete(record.id);
        this.pump();
      });
      this.running.set(record.id, { abort, done });
    }
  }

  private async run(queued: RenderRecord, signal: AbortSignal): Promise<void> {
    const { id } = queued;
    const outDir = path.join(this.deps.dir, id);
    this.save({ ...queued, status: 'running', attempts: queued.attempts + 1 });
    try {
      await rm(outDir, { recursive: true, force: true });
      await mkdir(outDir, { recursive: true });
      const scene = await this.prepare(queued, signal);
      this.report(id, 'video', 0, 'Making the video');
      const result = await this.deps.media.renderScene(scene, {
        outDir,
        hardwareEncoding: this.deps.settings.get().hardwareEncoding,
        signal,
        onProgress: throttle((fraction) => this.report(id, 'video', fraction, 'Making the video')),
      });
      signal.throwIfAborted();
      const { size } = await stat(result.videoPath);
      this.finish(
        { ...this.record(id), stage: 'done', progress: 1, duration: result.duration, size },
        'completed',
        'Ready',
      );
    } catch (error) {
      if (this.stopping) {
        this.save(waiting(queued));
        return;
      }
      await rm(outDir, { recursive: true, force: true });
      const record = this.deps.records.get(id);
      if (!record) return;
      if (signal.aborted) {
        this.finish(record, 'cancelled', 'Cancelled');
        return;
      }
      if (!(error instanceof AppError)) this.deps.log(error, `Render ${id} failed`);
      this.finish(record, 'failed', 'Failed', errorMessage(error));
    }
  }

  private async prepare(
    { id, project, quality }: RenderRecord,
    signal: AbortSignal,
  ): Promise<Scene> {
    const { characters, assets } = this.deps;
    this.report(id, 'voices', 0, 'Choosing voices');
    const cast = await characters.ensureVoices(
      [...new Set(project.lines.map((line) => line.characterId))],
      signal,
    );
    const background = this.background(project.video.backgroundId);

    const audio = await this.recordLines(id, project.lines, signal);
    const lines = project.lines.flatMap(({ characterId, text, emphasis }, index) => {
      const clip = audio[index];
      if (!clip) return [];
      return {
        characterId,
        text,
        emphasis,
        ...clip,
        words: estimateWordTimings(text, clip.duration),
      };
    });

    const filePath = (assetId: string | null) => {
      const asset = assets.find(assetId);
      return asset && assets.pathOf(asset);
    };
    return {
      settings: project.video,
      quality,
      seed: `${project.id}:${id}`,
      characters: cast.flatMap((character) => {
        const image = filePath(character.imageAssetId);
        if (!image) return [];
        return {
          id: character.id,
          imagePath: image,
          talkingImagePath: filePath(character.talkingImageAssetId),
          position: character.position,
          scale: character.scale,
        };
      }),
      lines,
      background: { path: assets.pathOf(background), duration: background.duration ?? 0 },
    };
  }

  private background(id: string | null): AssetRecord {
    const background = this.deps.assets.find(id) ?? this.deps.assets.newest('background');
    if (!background) {
      throw new AppError(
        'not_configured',
        'Upload gameplay first. It plays behind your characters.',
      );
    }
    return background;
  }

  private async recordLines(
    id: string,
    lines: ScriptLine[],
    signal: AbortSignal,
  ): Promise<{ audioPath: string; duration: number }[]> {
    const { characters, speech, media } = this.deps;
    const voices = lines.map((line) => characters.get(line.characterId).voice);
    let finished = 0;
    return mapLimit(lines, PARALLEL_LINES, async (line, index) => {
      signal.throwIfAborted();
      const voice = voices[index];
      if (!voice) throw new AppError('not_configured', `Line ${index + 1} has no voice.`);
      const audioPath = await speech.speak(
        voice.providerId,
        { text: line.text, voiceId: voice.voiceId, speed: voice.speed, emotion: line.emotion },
        signal,
      );
      const duration = await media.probe(audioPath).then(
        (info) => info.duration,
        () => null,
      );
      if (!duration) {
        await rm(audioPath, { force: true });
        throw new AppError(
          'provider',
          `The voice for line ${index + 1} came back unusable. Try again.`,
        );
      }
      finished++;
      this.report(
        id,
        'voices',
        finished / lines.length,
        `Recorded ${finished} of ${lines.length} lines`,
      );
      return { audioPath, duration };
    });
  }

  private record(id: string): RenderRecord {
    const record = this.deps.records.get(id);
    if (!record) throw notFound('Video');
    return record;
  }

  private save(record: RenderRecord): Render {
    const render = toPublic(this.deps.records.put(record));
    this.deps.events.publish({ type: 'render', render });
    return render;
  }

  private report(
    id: string,
    stage: Exclude<RenderStage, 'queued' | 'done'>,
    fraction: number,
    message: string,
  ): void {
    const start = STAGE_START[stage];
    const end = stage === 'voices' ? STAGE_START.video : 1;
    const record = this.deps.records.get(id);
    if (record?.status !== 'running') return;
    this.save({
      ...record,
      stage,
      message,
      progress: start + (end - start) * Math.min(1, fraction),
    });
  }

  private finish(
    record: RenderRecord,
    status: 'completed' | 'failed' | 'cancelled',
    message: string,
    error: string | null = null,
  ): Render {
    return this.save({ ...record, status, message, error, finishedAt: now() });
  }
}

function waiting(record: RenderRecord): RenderRecord {
  return {
    ...record,
    status: 'queued',
    stage: 'queued',
    progress: 0,
    message: 'Waiting to start',
  };
}

function toPublic({ project: _project, attempts: _attempts, ...record }: RenderRecord): Render {
  const url = (file: keyof typeof RENDER_FILES) =>
    record.status === 'completed' ? `/api/renders/${record.id}/${file}` : null;
  return {
    ...record,
    videoUrl: url('video'),
    posterUrl: url('poster'),
    srtUrl: url('srt'),
    vttUrl: url('vtt'),
  };
}

function throttle(report: (fraction: number) => void): (fraction: number) => void {
  let last = 0;
  return (fraction) => {
    const time = Date.now();
    if (time - last < PROGRESS_INTERVAL_MS) return;
    last = time;
    report(fraction);
  };
}
