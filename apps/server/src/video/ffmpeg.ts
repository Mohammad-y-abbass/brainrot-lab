import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { AppError } from '../lib/errors';
import { H264_HARDWARE, type HardwareEncoder } from './encoders';
import type { MediaInfo } from './types';

const LOG_TAIL_BYTES = 8 * 1024;

export interface ProcessOptions {
  signal?: AbortSignal;
  cwd?: string;
  /** Streamed to stdin. */
  input?: Iterable<Uint8Array> | AsyncIterable<Uint8Array>;
}

export interface FfmpegOptions extends ProcessOptions {
  /** Called with the output position in seconds while FFmpeg works. */
  onTime?: (seconds: number) => void;
  logLevel?: 'error' | 'info';
}

interface ProcessHooks {
  onStdout: (chunk: Buffer) => void;
}

/** Runs a program without a shell and resolves with the end of its log. */
async function run(
  program: 'ffmpeg' | 'ffprobe',
  args: string[],
  { signal, cwd, input }: ProcessOptions,
  { onStdout }: ProcessHooks,
): Promise<string> {
  signal?.throwIfAborted();
  const child = spawn(program, args, { cwd, signal, killSignal: 'SIGKILL', windowsHide: true });
  let log = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk: string) => {
    log = (log + chunk).slice(-LOG_TAIL_BYTES);
  });
  child.stdout.on('data', onStdout);

  const exit = new Promise<number | null>((resolve, reject) => {
    child.on('error', (error: NodeJS.ErrnoException) => {
      // After an abort the process is still closing: wait for that, so callers can delete its files.
      if (child.pid === undefined) reject(startError(program, error));
    });
    child.on('close', resolve);
  });
  // FFmpeg may stop reading early (or crash), its exit code is what counts then.
  const feeding = input
    ? pipeline(Readable.from(input), child.stdin).catch((error: unknown) => {
        if (!isBrokenPipe(error)) {
          child.kill('SIGKILL');
          throw error;
        }
      })
    : child.stdin.end();

  const [code] = await Promise.all([exit, feeding]);
  signal?.throwIfAborted();
  if (code !== 0) {
    throw new AppError('internal', `${program} failed: ${lastLines(log) || `exit code ${code}`}`);
  }
  return log;
}

function startError(program: string, error: NodeJS.ErrnoException): Error {
  if (error.code !== 'ENOENT') return error;
  return new AppError(
    'not_configured',
    `${program} was not found. Install FFmpeg and make sure it is on the PATH.`,
    undefined,
    { cause: error },
  );
}

function isBrokenPipe(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code ?? '';
  return ['EPIPE', 'ECONNRESET', 'ERR_STREAM_PREMATURE_CLOSE'].includes(code);
}

const lastLines = (log: string) => log.trim().split('\n').slice(-4).join('\n').slice(-600);

/** Overwrites the output. Resolves with the end of the FFmpeg log. */
export function runFfmpeg(args: string[], options: FfmpegOptions = {}): Promise<string> {
  const { onTime, logLevel = 'error', ...processOptions } = options;
  const globalArgs = ['-hide_banner', '-nostats', '-y', '-loglevel', logLevel];
  if (!options.input) globalArgs.push('-nostdin');
  if (onTime) globalArgs.push('-progress', 'pipe:1');
  return run('ffmpeg', [...globalArgs, ...args], processOptions, {
    onStdout: (chunk) => {
      const micros = [...chunk.toString().matchAll(/out_time_us=(\d+)/g)].at(-1)?.[1];
      if (micros) onTime?.(Number(micros) / 1e6);
    },
  });
}

/** Runs FFmpeg with its output on stdout (`pipe:1`) and returns those bytes. */
export async function readFfmpeg(args: string[], options: ProcessOptions = {}): Promise<Buffer> {
  const chunks: Buffer[] = [];
  await run('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', ...args], options, {
    onStdout: (chunk) => chunks.push(chunk),
  });
  return Buffer.concat(chunks);
}

interface ProbeStream {
  codec_type?: string;
  width?: number;
  height?: number;
  duration?: string;
  disposition?: { attached_pic?: number };
  side_data_list?: { rotation?: number }[];
}

interface ProbeOutput {
  streams?: ProbeStream[];
  format?: { duration?: string; format_name?: string };
}

const unreadable = (cause?: unknown) =>
  new AppError('bad_request', 'This file is not a readable media file.', undefined, { cause });

export async function probe(path: string, signal?: AbortSignal): Promise<MediaInfo> {
  let json = '';
  try {
    const args = ['-v', 'error', '-of', 'json', '-show_format', '-show_streams', '-i', path];
    await run('ffprobe', args, { signal }, { onStdout: (chunk) => (json += chunk) });
  } catch (error) {
    if (signal?.aborted || (error instanceof AppError && error.code === 'not_configured')) {
      throw error;
    }
    throw unreadable(error);
  }
  const { streams = [], format = {} } = JSON.parse(json) as ProbeOutput;
  // Cover art in an audio file shows up as a video stream.
  const video = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const audio = streams.find((s) => s.codec_type === 'audio');
  if (!video && !audio) throw unreadable();
  const isStill = /(^image2|_pipe$)/.test(format.format_name ?? '');
  const duration = Number(format.duration ?? video?.duration ?? audio?.duration);
  const rotation = video?.side_data_list?.find((data) => data.rotation !== undefined)?.rotation;
  const sideways = Math.abs(rotation ?? 0) % 180 === 90;
  return {
    duration: isStill || !(duration > 0) ? null : duration,
    width: (sideways ? video?.height : video?.width) ?? null,
    height: (sideways ? video?.width : video?.height) ?? null,
    hasVideo: video !== undefined,
    hasAudio: audio !== undefined,
  };
}

/** Writes a JPEG of a representative early frame, at most 720 px wide. */
export async function makePoster(
  videoPath: string,
  outPath: string,
  signal?: AbortSignal,
): Promise<void> {
  const filter = "thumbnail=60,scale='min(720,iw)':-2";
  const output = ['-frames:v', '1', '-update', '1', '-q:v', '3', outPath];
  await runFfmpeg(['-i', videoPath, '-an', '-vf', filter, ...output], { signal });
}

export interface FfmpegInfo {
  ok: boolean;
  version: string | null;
  /** H.264 hardware encoders that passed a test encode on this machine. */
  encoders: HardwareEncoder[];
}

let detection: Promise<FfmpegInfo> | undefined;

/** Cached for the life of the process once FFmpeg was found. */
export function detectFfmpeg(): Promise<FfmpegInfo> {
  detection ??= detect().then((info) => {
    if (!info.ok) detection = undefined;
    return info;
  });
  return detection;
}

async function detect(): Promise<FfmpegInfo> {
  let banner: string;
  try {
    banner = (await readFfmpeg(['-version'])).toString();
  } catch {
    return { ok: false, version: null, encoders: [] };
  }
  const version = /^ffmpeg version (\S+)/.exec(banner)?.[1] ?? null;
  const names = Object.keys(H264_HARDWARE) as HardwareEncoder[];
  const works = await Promise.all(names.map(encoderWorks));
  return { ok: true, version, encoders: names.filter((_, index) => works[index]) };
}

async function encoderWorks(name: HardwareEncoder): Promise<boolean> {
  const { globalArgs, filter, outputArgs } = H264_HARDWARE[name];
  const source = 'color=c=gray:s=640x360:r=30:d=0.2';
  try {
    await readFfmpeg(
      [...globalArgs, '-f', 'lavfi', '-i', source, '-vf', filter, ...outputArgs('draft')].concat(
        '-f',
        'null',
        '-',
      ),
      { signal: AbortSignal.timeout(8000) },
    );
    return true;
  } catch {
    return false;
  }
}

/** Removes files that may not exist. */
export async function removeAll(paths: string[]): Promise<void> {
  await Promise.all(paths.map((path) => rm(path, { recursive: true, force: true })));
}
