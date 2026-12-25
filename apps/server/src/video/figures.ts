import { copyFile } from 'node:fs/promises';
import path from 'node:path';
import { readFfmpeg, runFfmpeg } from './ffmpeg';
import type { Placement } from './layout';
import type { SceneCharacter } from './types';

/** Working size of the art, more than any render needs. */
const MAX_SIDE = 1600;
const VISIBLE_ALPHA = 12;
/** Corner radius of a photo without transparency, as a share of its shorter side. */
const PHOTO_CORNER = 0.08;

interface Bitmap {
  width: number;
  height: number;
  rgba: Buffer;
}

export interface FigureArt {
  /** Width divided by height that fits every image of the character. */
  aspect: number;
  idle: Bitmap;
  talking: Bitmap | null;
}

/** File names inside the work folder. */
export interface FigureFiles {
  idle: string;
  talking: string | null;
}

/** Without this, resizing blends the invisible colour of transparent pixels into the edges. */
const resizeClean = (scale: string) =>
  `format=gbrap,premultiply=inplace=1,${scale},unpremultiply=inplace=1,format=rgba`;

/** Loads the images of a character and trims the empty space around them. */
export async function loadArt(
  { imagePath, talkingImagePath }: SceneCharacter,
  workDir: string,
  signal?: AbortSignal,
): Promise<FigureArt> {
  const idle = await loadBitmap(imagePath, workDir, signal);
  const talking = talkingImagePath ? await loadBitmap(talkingImagePath, workDir, signal) : null;
  const idleBox = visibleBox(idle);
  if (!talking) return art(cutOut(idle, idleBox), null);

  // Matching canvases are drawn to line up, so they must be trimmed alike.
  const aligned = talking.width === idle.width && talking.height === idle.height;
  const talkingBox = visibleBox(talking);
  const shared = union(idleBox, talkingBox);
  return art(
    cutOut(idle, aligned ? shared : idleBox),
    cutOut(talking, aligned ? shared : talkingBox),
  );
}

function art(idle: Bitmap, talking: Bitmap | null): FigureArt {
  const aspects = [idle, talking ?? idle].map(({ width, height }) => width / height);
  return { idle, talking, aspect: Math.max(...aspects) };
}

async function loadBitmap(source: string, workDir: string, signal?: AbortSignal): Promise<Bitmap> {
  // FFmpeg reads a % anywhere in an image path as a numbered sequence. A copy with a plain name,
  // opened from inside the work folder, avoids that.
  const copy = `source${path.extname(source)}`;
  await copyFile(source, path.join(workDir, copy));
  const size = `scale='min(${MAX_SIDE},iw)':'min(${MAX_SIDE},ih)':force_original_aspect_ratio=decrease`;
  const output = ['-frames:v', '1', '-c:v', 'pam', '-f', 'image2pipe', 'pipe:1'];
  return parsePam(
    await readFfmpeg(['-i', copy, '-vf', resizeClean(size), ...output], { signal, cwd: workDir }),
  );
}

function parsePam(file: Buffer): Bitmap {
  const marker = 'ENDHDR\n';
  const headerEnd = file.indexOf(marker) + marker.length;
  const header = file.toString('latin1', 0, headerEnd);
  const field = (name: string) => Number(new RegExp(`${name} (\\d+)`).exec(header)?.[1]);
  return { width: field('WIDTH'), height: field('HEIGHT'), rgba: file.subarray(headerEnd) };
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function visibleBox({ width, height, rgba }: Bitmap): Box {
  const box = { left: width, top: height, right: 0, bottom: 0 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((rgba[(y * width + x) * 4 + 3] ?? 0) < VISIBLE_ALPHA) continue;
      if (x < box.left) box.left = x;
      if (x >= box.right) box.right = x + 1;
      if (y < box.top) box.top = y;
      box.bottom = y + 1;
    }
  }
  return box.bottom === 0 ? { left: 0, top: 0, right: width, bottom: height } : box;
}

const union = (a: Box, b: Box): Box => ({
  left: Math.min(a.left, b.left),
  top: Math.min(a.top, b.top),
  right: Math.max(a.right, b.right),
  bottom: Math.max(a.bottom, b.bottom),
});

function cutOut(source: Bitmap, box: Box): Bitmap {
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = ((box.top + y) * source.width + box.left) * 4;
    source.rgba.copy(rgba, y * width * 4, from, from + width * 4);
  }
  const bitmap = { width, height, rgba };
  if (isOpaque(bitmap)) roundCorners(bitmap);
  return bitmap;
}

function isOpaque({ rgba }: Bitmap): boolean {
  for (let i = 3; i < rgba.length; i += 4) if ((rgba[i] ?? 0) < 250) return false;
  return true;
}

/** Turns a plain photo into a card, which looks intentional next to cut-out characters. */
function roundCorners({ width, height, rgba }: Bitmap): void {
  const radius = Math.min(width, height) * PHOTO_CORNER;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = Math.max(radius - x - 0.5, x + 0.5 - (width - radius), 0);
      const dy = Math.max(radius - y - 0.5, y + 0.5 - (height - radius), 0);
      const coverage = Math.min(1, Math.max(0, radius - Math.hypot(dx, dy) + 0.5));
      rgba[(y * width + x) * 4 + 3] = Math.round(coverage * 255);
    }
  }
}

/** Writes the images at the exact size they have in the video. */
export async function writeFigure(
  { idle, talking }: FigureArt,
  { width, height }: Pick<Placement, 'width' | 'height'>,
  target: { workDir: string; prefix: string },
  signal?: AbortSignal,
): Promise<FigureFiles> {
  const size = `${Math.round(width)}:${Math.round(height)}`;
  const fit = resizeClean(
    `scale=${size}:force_original_aspect_ratio=decrease:flags=lanczos,` +
      `pad=${size}:(ow-iw)/2:oh-ih:color=black@0`,
  );
  const write = async (bitmap: Bitmap, name: string) => {
    const file = `${target.prefix}-${name}.png`;
    const format = ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${bitmap.width}x${bitmap.height}`];
    await runFfmpeg([...format, '-i', 'pipe:0', '-vf', fit, '-frames:v', '1', file], {
      signal,
      cwd: target.workDir,
      input: [bitmap.rgba],
    });
    return file;
  };
  return {
    idle: await write(idle, 'idle'),
    talking: talking ? await write(talking, 'talking') : null,
  };
}
