import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { probe, runFfmpeg } from '../../src/video/ffmpeg';
import { prepareVoiceSample } from '../../src/video/voiceSample';

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'brainrot-lab-sample-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

const clean = async (name: string, source: string): Promise<number | null> => {
  const input = path.join(dir, `${name}.wav`);
  const output = path.join(dir, `${name}-clean.mp3`);
  await runFfmpeg(['-f', 'lavfi', '-i', source, input]);
  await prepareVoiceSample(input, output);
  return (await probe(output)).duration;
};

test('trims silence at both ends but keeps pauses', async () => {
  const speech = "aevalsrc='0.3*sin(880*t)*(between(t,2,4)+between(t,5,7))':s=44100:d=10";
  expect(await clean('padded', speech)).toBeCloseTo(5.2, 0);
}, 30_000);

test('caps long recordings', async () => {
  expect(await clean('long', 'sine=f=300:d=150')).toBeCloseTo(120, 0);
}, 30_000);
