import path from 'node:path';
import { round } from './expression';
import { readFfmpeg, runFfmpeg } from './ffmpeg';
import type { Timeline } from './timeline';
import { SAMPLE_RATE, toSamples, WavTrack } from './wav';

/** What social platforms play back at. */
const TARGET_LUFS = -14;
const MAX_BOOST_DB = 20;
/** Speech level every character is brought to, as a share of full scale. */
const SPEECH_RMS = 0.1;

export interface AudioMix {
  path: string;
  /** Correction that brings the mix to the target loudness. */
  gainDb: number;
}

interface MixJob {
  timeline: Timeline;
  workDir: string;
  signal?: AbortSignal;
  onProgress: (fraction: number) => void;
}

/** Puts every line at its exact position in one track. */
export async function mixAudio(job: MixJob): Promise<AudioMix> {
  const { workDir, signal, onProgress } = job;
  const speech = path.join(workDir, 'speech.wav');
  await writeSpeech(speech, job, (fraction) => onProgress(fraction * 0.9));
  const measure = ['-af', 'ebur128', '-f', 'null', '-'];
  const log = await runFfmpeg(['-i', speech, ...measure], { signal, logLevel: 'info' });
  onProgress(1);
  return { path: speech, gainDb: loudnessCorrection(log) };
}

async function writeSpeech(
  outPath: string,
  { timeline: { lines, duration }, signal }: MixJob,
  onProgress: (fraction: number) => void,
): Promise<void> {
  const levels = new Map<string, SpeechLevel>();
  const raw = await WavTrack.create(`${outPath}.raw`, duration);
  const track = await WavTrack.create(outPath, duration);
  try {
    // Voices from different providers vary a lot in volume, so measure each character first.
    // A whole script does not fit in memory, hence the second pass over a file.
    for (const [index, line] of lines.entries()) {
      const slot = (lines[index + 1]?.start ?? duration) - line.start;
      const clip = await decode(line.audioPath, slot, signal);
      const level = levels.get(line.characterId) ?? { energy: 0, samples: 0, peak: 0 };
      levels.set(line.characterId, addLevel(level, clip));
      await raw.mix(clip, line.start, 1);
      onProgress((index + 1) / lines.length);
    }
    for (const [index, line] of lines.entries()) {
      signal?.throwIfAborted();
      const slot = (lines[index + 1]?.start ?? duration) - line.start;
      const clip = await raw.read(line.start, slot);
      await track.mix(clip, line.start, speechGain(levels.get(line.characterId)));
    }
  } finally {
    await Promise.all([raw.close(), track.close()]);
  }
}

/** Decodes to mono samples at the project rate. */
async function decode(source: string, seconds: number, signal?: AbortSignal): Promise<Int16Array> {
  const pcm = await readFfmpeg(
    [
      ...['-i', source, '-vn', '-t', String(round(seconds, 6))],
      ...['-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 's16le', 'pipe:1'],
    ],
    { signal },
  );
  return toSamples(pcm);
}

interface SpeechLevel {
  energy: number;
  samples: number;
  peak: number;
}

/** Adds up the loudness of the parts of a clip that are not silence. */
function addLevel(level: SpeechLevel, clip: Int16Array): SpeechLevel {
  let { energy, samples, peak } = level;
  for (const sample of clip) {
    const value = Math.abs(sample) / 32_768;
    if (value > peak) peak = value;
    if (value < 0.003) continue;
    energy += value * value;
    samples++;
  }
  return { energy, samples, peak };
}

function speechGain(level: SpeechLevel | undefined): number {
  if (!level || level.samples === 0) return 1;
  const wanted = SPEECH_RMS / Math.sqrt(level.energy / level.samples);
  return Math.min(wanted, 0.98 / level.peak, 10);
}

function loudnessCorrection(log: string): number {
  const measured = Number([...log.matchAll(/\bI:\s+(-?[\d.]+) LUFS/g)].at(-1)?.[1]);
  const isSilent = !(measured > -60);
  return isSilent ? 0 : Math.min(MAX_BOOST_DB, round(TARGET_LUFS - measured, 2));
}
