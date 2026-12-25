import { mkdtemp, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FORMATS, type RenderQuality } from '@brainrot-lab/shared';
import { AppError } from '../lib/errors';
import { type AudioMix, mixAudio } from './audio';
import { buildAss } from './captions';
import { encoderCandidates, type VideoEncoder } from './encoders';
import { round } from './expression';
import { detectFfmpeg, makePoster, removeAll, runFfmpeg } from './ffmpeg';
import { loadArt, writeFigure } from './figures';
import { installFonts } from './fonts';
import { ASS_FILE, buildGraph, FONTS_DIR, FPS, type PlacedFigure } from './graph';
import { captionCenter, type Placement, placeCharacter } from './layout';
import { toSrt, toVtt } from './subtitles';
import { buildTimeline, type Timeline } from './timeline';
import type { RenderOptions, RenderResult, Scene } from './types';

const SIZE_FACTOR: Record<RenderQuality, number> = { draft: 0.5, standard: 1, high: 1 };
/** Share of the progress bar for each step. */
const AUDIO_SHARE = 0.1;
const POSTER_SHARE = 0.02;

/** Renders a scene to a video with poster and subtitle files. Leaves nothing behind on failure. */
export async function renderScene(scene: Scene, options: RenderOptions): Promise<RenderResult> {
  const { outDir, signal, onProgress } = options;
  if (scene.lines.length === 0) {
    throw new AppError('bad_request', 'Add at least one line before rendering.');
  }
  signal?.throwIfAborted();
  const outputs = {
    videoPath: path.resolve(outDir, 'video.mp4'),
    posterPath: path.resolve(outDir, 'poster.jpg'),
    srtPath: path.resolve(outDir, 'captions.srt'),
    vttPath: path.resolve(outDir, 'captions.vtt'),
  };
  const workDir = await mkdtemp(path.resolve(outDir, '.work-'));
  try {
    const timeline = buildTimeline(scene);
    const audio = await mixAudio({
      ...{ scene, timeline, workDir, signal },
      onProgress: (fraction) => onProgress?.(fraction * AUDIO_SHARE),
    });
    const { figures, centerY } = await prepareFigures(scene, workDir, signal);
    const hasCaptions = await writeCaptions(scene, timeline, centerY, workDir);

    const draft = path.join(workDir, 'video.mp4');
    const job = { scene, timeline, audio, figures, hasCaptions, workDir, outPath: draft };
    await encodeWithFallback(job, options);
    await makePoster(draft, outputs.posterPath, signal);
    await writeFile(outputs.srtPath, toSrt(timeline.lines));
    await writeFile(outputs.vttPath, toVtt(timeline.lines));
    signal?.throwIfAborted();
    await rename(draft, outputs.videoPath);
    onProgress?.(1);
    return { ...outputs, duration: frameCount(timeline) / FPS };
  } catch (error) {
    await removeAll(Object.values(outputs));
    throw error;
  } finally {
    await removeAll([workDir]);
  }
}

const frameCount = ({ duration }: Timeline) => Math.ceil(duration * FPS);

async function prepareFigures(scene: Scene, workDir: string, signal?: AbortSignal) {
  const { format, captions } = scene.settings;
  const speakers = new Set(scene.lines.map(({ characterId }) => characterId));
  const figures: PlacedFigure[] = [];
  const fullSizes: Placement[] = [];
  for (const character of scene.characters.filter(({ id }) => speakers.has(id))) {
    const { id, position, scale } = character;
    const art = await loadArt(character, workDir, signal);
    const fullSize = placeCharacter(format, { position, scale, aspect: art.aspect });
    const placement = scalePlacement(fullSize, SIZE_FACTOR[scene.quality]);
    const target = { workDir, prefix: `figure${figures.length}` };
    figures.push({ id, placement, files: await writeFigure(art, placement, target, signal) });
    fullSizes.push(fullSize);
  }
  return { figures, centerY: captionCenter(format, captions.position, fullSizes) };
}

const scalePlacement = ({ left, top, width, height }: Placement, factor: number): Placement => ({
  left: left * factor,
  top: top * factor,
  width: width * factor,
  height: height * factor,
});

async function writeCaptions(
  { settings: { captions, format } }: Scene,
  { lines }: Timeline,
  centerY: number,
  workDir: string,
): Promise<boolean> {
  const ass = buildAss({ lines, settings: captions, format, centerY });
  if (!ass) return false;
  await installFonts(path.join(workDir, FONTS_DIR));
  await writeFile(path.join(workDir, ASS_FILE), ass);
  return true;
}

interface EncodeJob {
  scene: Scene;
  timeline: Timeline;
  audio: AudioMix;
  figures: PlacedFigure[];
  hasCaptions: boolean;
  workDir: string;
  outPath: string;
}

/** A hardware encoder can still fail on a real video, so software is always the last resort. */
async function encodeWithFallback(job: EncodeJob, options: RenderOptions): Promise<void> {
  const { encoders, version } = await detectFfmpeg();
  const candidates = encoderCandidates(options.hardwareEncoding, encoders);
  // FFmpeg 7 renamed the option that reads a filter graph from a file.
  const isOld = Number.parseInt(version ?? '', 10) < 7;
  const graphOption = isOld ? '-filter_complex_script' : '-/filter_complex';
  for (const [index, encoder] of candidates.entries()) {
    try {
      return await encode(job, encoder, graphOption, options);
    } catch (error) {
      if (options.signal?.aborted || index === candidates.length - 1) throw error;
    }
  }
}

async function encode(
  { scene, timeline, audio, figures, hasCaptions, workDir, outPath }: EncodeJob,
  encoder: VideoEncoder,
  graphOption: string,
  { signal, onProgress }: RenderOptions,
): Promise<void> {
  const { settings, quality, background } = scene;
  const format = FORMATS[settings.format];
  const factor = SIZE_FACTOR[quality];
  const { images, filter } = buildGraph({
    ...{ timeline, figures, hasCaptions },
    size: { width: format.width * factor, height: format.height * factor },
    effects: settings.effects,
    accent: settings.captions.accent,
    encoderFilter: encoder.filter,
  });
  // FFmpeg runs inside the work folder, so no path needs escaping inside the graph.
  await writeFile(path.join(workDir, 'graph.txt'), filter);

  const seconds = frameCount(timeline) / FPS;
  const start = settings.randomBackgroundStart ? backgroundStart(scene, seconds) : 0;
  const audioFilter = `volume=${audio.gainDb}dB,alimiter=limit=0.85:level=false,aresample=48000`;
  await runFfmpeg(
    [
      ...encoder.globalArgs,
      ...['-stream_loop', '-1', '-ss', String(start), '-an', '-i', path.resolve(background.path)],
      ...images.flatMap((image) => ['-i', image]),
      ...['-i', audio.path, graphOption, 'graph.txt'],
      ...['-map', '[video]', '-map', `${images.length + 1}:a`, '-t', String(round(seconds, 6))],
      ...encoder.outputArgs(quality),
      ...['-r', String(FPS), '-g', String(FPS * 2)],
      ...['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'],
      ...['-af', audioFilter, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2'],
      ...['-movflags', '+faststart', outPath],
    ],
    {
      signal,
      cwd: workDir,
      onTime: (time) => {
        const share = 1 - AUDIO_SHARE - POSTER_SHARE;
        onProgress?.(AUDIO_SHARE + Math.min(1, time / seconds) * share);
      },
    },
  );
}

/** A point in the background picked by the seed. Avoids the loop seam when the clip is long enough. */
function backgroundStart({ seed, background }: Scene, seconds: number): number {
  const { duration } = background;
  const range = duration > seconds ? duration - seconds : duration;
  return round(seededFraction(seed) * Math.max(0, range), 2);
}

/** FNV-1a hash with a final mix, mapped to 0..1. */
function seededFraction(seed: string): number {
  let hash = 0x811c9dc5;
  for (const character of seed) {
    hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32;
}
