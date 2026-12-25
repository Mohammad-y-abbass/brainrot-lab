import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** A plain silhouette with air around it, like a cut-out photo. */
export function figureArt(color: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000"><g fill="#${color}"><circle cx="400" cy="330" r="170"/><path d="M110 1000v-90c0-190 130-320 290-320s290 130 290 320v90Z"/></g></svg>`;
}

/** A scene of drifting shapes, different for every seed. */
export function backgroundArt(seed: number): string {
  const palettes = [
    ['#0f2f4f', '#1f6f8b', '#f2a65a', '#f6d6a8'],
    ['#2b1a3f', '#7a3b69', '#e86a58', '#ffd29d'],
    ['#0d3b2e', '#2f7d4f', '#9bd36a', '#f4f1bb'],
    ['#1b2440', '#38508c', '#8fb8ff', '#e8f1ff'],
  ];
  const colors = palettes[seed % palettes.length] ?? [];
  const random = (n: number) => Math.abs(Math.sin((n + 1) * 91.7 + seed * 13.3));
  const blocks = Array.from({ length: 26 }, (_, i) => {
    const size = 120 + random(i) * 240;
    const [x, y] = [random(i + 40) * 1080 - 60, random(i + 80) * 1920];
    return `<rect x="${x}" y="${y}" width="${size}" height="${size * 0.55}" rx="14" fill="${colors[1 + (i % 3)]}" opacity="${0.35 + random(i + 7) * 0.6}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920" preserveAspectRatio="xMidYMid slice"><rect width="1080" height="1920" fill="${colors[0]}"/>${blocks.join('')}</svg>`;
}

/** Eight short notes, enough to hear that playback works. */
export function toneWav(seconds: number): Buffer {
  const rate = 16_000;
  const samples = Math.round(rate * seconds);
  const file = Buffer.alloc(44 + samples * 2);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + samples * 2, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const note = 220 * 2 ** ([0, 3, 7, 10, 12, 10, 7, 3][Math.floor((i / samples) * 8)] ?? 0 / 12);
    const value = Math.sin((2 * Math.PI * (note % 700) * i) / rate) * 2500;
    file.writeInt16LE(Math.round(value), 44 + i * 2);
  }
  return file;
}

/** A small real video, made once with FFmpeg when it is installed. */
export async function sampleVideo(): Promise<Buffer | null> {
  const file = path.join(tmpdir(), 'brainrot-lab-mock-sample.mp4');
  if (!existsSync(file)) {
    const source = 'testsrc2=size=540x960:rate=30:duration=6';
    const args = ['-y', '-f', 'lavfi', '-i', source, '-pix_fmt', 'yuv420p', file];
    const made = await new Promise<boolean>((resolve) => {
      execFile('ffmpeg', args, (error) => resolve(!error));
    });
    if (!made) return null;
  }
  return readFile(file);
}
