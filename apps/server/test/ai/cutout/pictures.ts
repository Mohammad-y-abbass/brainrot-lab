import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { runFfmpeg } from '../../../src/video/ffmpeg';

/** Drawn on a 400 × 600 canvas: white eyes, a white shirt, brown hair and a red cap. */
const CHARACTER = `
  <g stroke="#1a1a1a" stroke-width="6" stroke-linejoin="round">
    <path d="M130 560 L130 330 Q200 290 270 330 L270 560 Z" fill="#ffffff"/>
    <path d="M130 345 Q60 380 90 470 L130 440 Z" fill="#f2b48c"/>
    <path d="M270 345 Q340 380 310 470 L270 440 Z" fill="#f2b48c"/>
    <ellipse cx="200" cy="200" rx="105" ry="120" fill="#f2b48c"/>
    <path d="M95 170 Q100 60 200 60 Q300 60 305 170 Z" fill="#d7263d"/>
    <circle cx="165" cy="200" r="28" fill="#ffffff"/>
    <circle cx="235" cy="200" r="28" fill="#ffffff"/>
    <path d="M160 265 Q200 295 240 265" fill="none"/>
  </g>
  <circle cx="168" cy="203" r="9" fill="#1a1a1a"/>
  <circle cx="232" cy="203" r="9" fill="#1a1a1a"/>
  <path d="M300 150 l45 -25 l-10 40 Z" fill="#6b3e1f"/>`;

export const WHITE = '<rect width="400" height="600" fill="#ffffff"/>';
export const GREEN = '<rect width="400" height="600" fill="#1fb141"/>';
export const GRADIENT = `
  <linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d3dbe6"/>
  </linearGradient><rect width="400" height="600" fill="url(#g)"/>`;
export const BUSY = `
  <rect width="400" height="600" fill="#7ec8e3"/><rect y="300" width="400" height="300" fill="#4b8b3b"/>
  <circle cx="60" cy="80" r="50" fill="#ffd23f"/><rect x="300" width="100" height="420" fill="#8d6e63"/>
  <rect x="20" y="200" width="60" height="260" fill="#c0392b"/>`;

export interface PictureOptions {
  backdrop?: string;
  character?: string;
  /** Pixels. The height is one and a half times this. */
  width?: number;
}

export async function drawPicture(
  file: string,
  { backdrop = '', character = CHARACTER, width = 400 }: PictureOptions = {},
): Promise<string> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600">${backdrop}${character}</svg>`;
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
  await writeFile(file, png);
  return file;
}

/** `quality` as FFmpeg counts it: 2 is best, 31 is worst. */
export async function toJpeg(png: string, quality: number): Promise<string> {
  const file = `${path.join(path.dirname(png), path.basename(png, '.png'))}.jpg`;
  await runFfmpeg(['-i', png, '-q:v', String(quality), '-update', '1', file]);
  return file;
}
