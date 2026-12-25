import { mkdir, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { probe, runFfmpeg } from '../../src/video/ffmpeg';
import { renderScene } from '../../src/video/render';
import type { Scene } from '../../src/video/types';
import { sceneLine, settings } from './fixtures';

let root: string;
let scene: Scene;

beforeAll(async () => {
  // Quotes, colons, spaces and percent signs all mean something to FFmpeg.
  root = path.join(await mkdtemp(path.join(tmpdir(), 'brainrot-lab-')), "it's a: 100%d, [test]");
  await mkdir(root);
  const file = (name: string) => path.join(root, name);
  const color = 'testsrc2=s=320x240:r=24:d=1';
  await runFfmpeg(['-f', 'lavfi', '-i', color, '-pix_fmt', 'yuv420p', file('background.mp4')]);
  await runFfmpeg(['-f', 'lavfi', '-i', 'sine=f=300:d=1.2', file('voice.wav')]);
  for (const [name, tint] of Object.entries({ idle: 'red', talk: 'orange' })) {
    const figure = `color=${tint}:s=160x300,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*lt(hypot((X-80)/80,(Y-150)/150),1)'`;
    await runFfmpeg([
      '-f',
      'lavfi',
      '-i',
      figure,
      '-frames:v',
      '1',
      '-update',
      '1',
      file(`${name}.png`),
    ]);
  }

  const character = {
    imagePath: file('idle.png'),
    talkingImagePath: file('talk.png'),
    position: 'left' as const,
    scale: 1,
  };
  const voice = { audioPath: file('voice.wav'), duration: 1.2 };
  scene = {
    settings: settings({
      lineGap: 0.1,
      effects: { vignette: true, progressBar: true },
    }),
    quality: 'draft',
    characters: [
      { ...character, id: 'a' },
      { ...character, id: 'b', talkingImagePath: null },
    ],
    lines: [
      sceneLine('Hello there friend', { ...voice, characterId: 'a' }),
      sceneLine('Oh {no}!', { ...voice, characterId: 'b', emphasis: true }),
    ],
    background: { path: file('background.mp4'), duration: 1 },
    seed: 'test',
  };
}, 30_000);

afterAll(() => rm(path.dirname(root), { recursive: true, force: true }));

async function outputFolder(name: string): Promise<string> {
  const dir = path.join(root, name);
  await mkdir(dir);
  return dir;
}

test('renders a video with every effect on', async () => {
  const outDir = await outputFolder('done');
  const progress: number[] = [];
  const onProgress = (fraction: number) => progress.push(fraction);
  const result = await renderScene(scene, { outDir, hardwareEncoding: 'auto', onProgress });

  const info = await probe(result.videoPath);
  expect(info).toMatchObject({ width: 540, height: 960, hasVideo: true, hasAudio: true });
  expect(result.duration).toBeCloseTo(3.2, 1);
  expect(info.duration).toBeCloseTo(result.duration, 1);
  expect((await readdir(outDir)).sort()).toEqual([
    'captions.srt',
    'captions.vtt',
    'poster.jpg',
    'video.mp4',
  ]);
  const meter = ['-i', result.videoPath, '-af', 'ebur128', '-f', 'null', '-'];
  const loudness = [...(await runFfmpeg(meter, { logLevel: 'info' })).matchAll(/I:\s+(\S+) LUFS/g)];
  expect(Math.abs(Number(loudness.at(-1)?.[1]) + 14)).toBeLessThan(1.5);
  expect(await readFile(result.srtPath, 'utf8')).toContain('Oh {no}!');
  expect(progress.at(-1)).toBe(1);
  expect(progress).toEqual([...progress].sort((a, b) => a - b));
}, 30_000);

test('an abort stops the render and leaves no files', async () => {
  const outDir = await outputFolder('aborted');
  const controller = new AbortController();
  const render = renderScene(scene, {
    ...{ outDir, hardwareEncoding: 'off', signal: controller.signal },
    onProgress: (fraction) => {
      if (fraction > 0.1) controller.abort();
    },
  });
  await expect(render).rejects.toThrow(/abort/i);
  expect(await readdir(outDir)).toEqual([]);
}, 30_000);

test('a failure leaves no files either', async () => {
  const outDir = await outputFolder('failed');
  const broken = { ...scene, background: { path: '/missing.mp4', duration: 1 } };
  await expect(renderScene(broken, { outDir, hardwareEncoding: 'off' })).rejects.toThrow(/ffmpeg/);
  expect(await readdir(outDir)).toEqual([]);
}, 30_000);

test('rejects files that are not media', async () => {
  await expect(probe(new URL(import.meta.url).pathname)).rejects.toMatchObject({
    code: 'bad_request',
  });
});
