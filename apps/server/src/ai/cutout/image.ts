import { AppError } from '../../lib/errors';
import { readFfmpeg, runFfmpeg } from '../../video/ffmpeg';
import type { CallOptions } from '../types';
import type { Steps } from './cooperative';

/** RGBA, 8 bits per channel, no padding. */
export interface Image {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Refuses pictures that would need gigabytes to decode. */
const MAX_SOURCE_PIXELS = 100_000_000;
const SEE_THROUGH = 32;
const MIN_SEE_THROUGH_SHARE = 0.05;
const VISIBLE = 16;
const MARGIN = 2;

/** Decodes the first frame, upright and scaled down to fit `maxSide`. */
export async function readImage(
  path: string,
  maxSide: number,
  { signal }: CallOptions = {},
): Promise<Image> {
  const scale = `scale='min(${maxSide},iw)':'min(${maxSide},ih)':force_original_aspect_ratio=decrease`;
  // PAM is raw RGBA behind a small header, so the size after rotation needs no second call.
  const output = ['-frames:v', '1', '-vf', `${scale},format=rgba`, '-c:v', 'pam'];
  const input = ['-max_pixels', String(MAX_SOURCE_PIXELS), '-i', path];
  let pam: Buffer;
  try {
    pam = await readFfmpeg([...input, ...output, '-f', 'image2pipe', 'pipe:1'], { signal });
  } catch (cause) {
    signal?.throwIfAborted();
    if (cause instanceof AppError && cause.code === 'not_configured') throw cause;
    throw new AppError('bad_request', "This picture can't be read.", undefined, { cause });
  }
  return parsePam(pam);
}

function parsePam(pam: Buffer): Image {
  const end = 'ENDHDR\n';
  const headerLength = pam.indexOf(end) + end.length;
  const header = pam.toString('latin1', 0, headerLength);
  const width = Number(/^WIDTH (\d+)$/m.exec(header)?.[1]);
  const height = Number(/^HEIGHT (\d+)$/m.exec(header)?.[1]);
  const data = pam.subarray(headerLength, headerLength + width * height * 4);
  if (!data.length || data.length !== width * height * 4) {
    throw new AppError('bad_request', "This picture can't be read.");
  }
  return { width, height, data };
}

export async function writePng(
  { width, height, data }: Image,
  path: string,
  { signal }: CallOptions = {},
): Promise<void> {
  const input = ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', 'pipe:0'];
  await runFfmpeg([...input, '-c:v', 'png', '-f', 'image2pipe', path], { signal, input: [data] });
}

/** A real cut-out is see-through in a good part of the picture and around its edge. */
export function hasTransparentBackdrop({ width, height, data }: Image): boolean {
  let all = 0;
  let border = 0;
  for (let y = 0, pixel = 0; y < height; y++) {
    for (let x = 0; x < width; x++, pixel++) {
      if ((data[pixel * 4 + 3] ?? 255) >= SEE_THROUGH) continue;
      all++;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) border++;
    }
  }
  const borderLength = 2 * (width + height) - 4;
  return (
    all >= width * height * MIN_SEE_THROUGH_SHARE && border >= borderLength * MIN_SEE_THROUGH_SHARE
  );
}

/**
 * Cuts away empty space. There is no margin below: characters stand on the frame's bottom edge.
 * Returns null when nothing is visible.
 */
export function* trim({ width, height, data }: Image): Steps<Image | null> {
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) < VISIBLE) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      bottom = y;
    }
    yield;
  }
  if (bottom < 0) return null;
  left = Math.max(0, left - MARGIN);
  top = Math.max(0, top - MARGIN);
  right = Math.min(width - 1, right + MARGIN);
  const trimmed = { width: right - left + 1, height: bottom - top + 1 };
  const result = new Uint8Array(trimmed.width * trimmed.height * 4);
  for (let y = 0; y < trimmed.height; y++) {
    const from = ((top + y) * width + left) * 4;
    result.set(data.subarray(from, from + trimmed.width * 4), y * trimmed.width * 4);
  }
  return { ...trimmed, data: result };
}
