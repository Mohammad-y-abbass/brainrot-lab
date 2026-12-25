import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCutoutEngine } from '../../../src/ai/cutout';
import { type Image, readImage } from '../../../src/ai/cutout/image';
import { BUSY, drawPicture, GRADIENT, GREEN, toJpeg, WHITE } from './pictures';

const engine = createCutoutEngine();
let dir: string;
let count = 0;
const file = (extension = 'png') => path.join(dir, `${++count}.${extension}`);

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'brainrot-lab-cutout-'));
});
afterAll(() => rm(dir, { recursive: true }));

async function cut(source: string, force = false) {
  const outPath = file();
  await engine.removeBackground({ path: source, outPath, force });
  return { image: await readImage(outPath, 4096) };
}

/** Colour at a point of the 400 × 600 drawing, whose cut-out starts at x 72, y 57. */
function colourAt({ width, data }: Image, x: number, y: number, scale = 1): number[] {
  const column = Math.round((x - 72) * scale);
  const row = Math.round((y - 57) * scale);
  return [...data.subarray((row * width + column) * 4, (row * width + column) * 4 + 4)];
}

/** Share of visible, soft or solid pixels that `matches`. */
function shareOf(
  { data }: Image,
  matches: (r: number, g: number, b: number, a: number) => boolean,
) {
  let visible = 0;
  let found = 0;
  for (let at = 0; at < data.length; at += 4) {
    const [r = 0, g = 0, b = 0, a = 0] = data.subarray(at, at + 4);
    if (a < 16) continue;
    visible++;
    if (matches(r, g, b, a)) found++;
  }
  return found / visible;
}

const isSolidWhite = ([r = 0, g = 0, b = 0, a = 0]: number[]) =>
  Math.min(r, g, b) > 240 && a === 255;

describe('plain backdrops', () => {
  it.each([
    ['white', WHITE, 400, 0],
    ['a white JPEG', WHITE, 400, 10],
    ['a green screen', GREEN, 400, 0],
    ['a green screen JPEG', GREEN, 800, 6],
    ['a gradient', GRADIENT, 400, 0],
    ['a gradient JPEG', GRADIENT, 800, 6],
  ])('removes %s and keeps the white eyes and shirt', async (_, backdrop, width, quality) => {
    const png = await drawPicture(file(), { backdrop, width });
    const { image } = await cut(quality ? await toJpeg(png, quality) : png);
    const scale = width / 400;
    // The arms are the widest part. The cut-out has no margin at the bottom.
    expect(image.width / scale).toBeGreaterThan(245);
    expect(image.width / scale).toBeLessThan(285);
    expect(image.height / scale).toBeGreaterThan(500);
    expect(image.height / scale).toBeLessThan(515);
    expect(isSolidWhite(colourAt(image, 150, 200, scale))).toBe(true);
    expect(isSolidWhite(colourAt(image, 200, 450, scale))).toBe(true);
    expect(colourAt(image, 80, 60, scale)[3]).toBe(0);
  });

  it('leaves soft edges without a white halo', async () => {
    const { image } = await cut(await drawPicture(file(), { backdrop: WHITE }));
    expect(shareOf(image, (_r, _g, _b, a) => a < 255)).toBeGreaterThan(0.001);
    // Every soft pixel lies on the black outline or the brown hair.
    expect(shareOf(image, (r, _g, _b, a) => a < 255 && r > 140)).toBeLessThan(0.0002);
  });

  it('leaves no green behind, not even between arm and body', async () => {
    const ring =
      '<circle cx="200" cy="300" r="120" fill="none" stroke="#b5179e" stroke-width="40"/>';
    const source = await drawPicture(file(), { backdrop: GREEN, character: ring });
    const { image } = await cut(source);
    expect(shareOf(image, (r, g) => g > r)).toBe(0);
    const centre = (Math.floor(image.height / 2) * image.width + Math.floor(image.width / 2)) * 4;
    expect(image.data[centre + 3]).toBe(0);
  });

  it('keeps a white shirt that is cut off by the bottom edge or has a gap in its outline', async () => {
    const shirt = (gap: string) =>
      `<g stroke="#111" stroke-width="6" fill="#fff"><circle cx="200" cy="180" r="90"/>
       <path d="M60 700 V380 Q200 300 340 380 V700" stroke-dasharray="${gap}"/></g>`;
    for (const gap of ['none', '300 2']) {
      const character = shirt(gap);
      const source = await drawPicture(file(), { backdrop: WHITE, character, width: 800 });
      const { image } = await cut(source);
      const chest = (Math.floor(image.height * 0.85) * image.width + (image.width >> 1)) * 4;
      expect(isSolidWhite([...image.data.subarray(chest, chest + 4)])).toBe(true);
    }
  });

  it('turns photos upright by their EXIF orientation', async () => {
    const jpeg = await readFile(await toJpeg(await drawPicture(file(), { backdrop: WHITE }), 2));
    const rotated = file('jpg');
    await writeFile(rotated, Buffer.concat([jpeg.subarray(0, 2), exif(6), jpeg.subarray(2)]));
    const { image } = await cut(rotated);
    expect(image.width).toBeGreaterThan(image.height);
  });

  it('is fast and lets other work through', async () => {
    const source = await drawPicture(file(), { backdrop: WHITE, width: 1365 });
    let turns = 0;
    const timer = setInterval(() => turns++, 5);
    const started = performance.now();
    await cut(source);
    clearInterval(timer);
    expect(performance.now() - started).toBeLessThan(3000);
    expect(turns).toBeGreaterThan(5);
  });
});

describe('pictures that need no work, or can not work', () => {
  it('recognises real cut-outs only', async () => {
    const cutout = await drawPicture(file());
    const opaque = await drawPicture(file(), { backdrop: BUSY });
    const speck = await drawPicture(file(), {
      backdrop: '<path d="M4 0 H400 V600 H0 V4 Z" fill="#fff"/>',
    });
    await expect(engine.isTransparent(cutout)).resolves.toBe(true);
    await expect(engine.isTransparent(opaque)).resolves.toBe(false);
    await expect(engine.isTransparent(speck)).resolves.toBe(false);
  });

  it('only trims a picture that is transparent already', async () => {
    const { image } = await cut(await drawPicture(file()));
    expect(image.width).toBeLessThan(290);
    expect(isSolidWhite(colourAt(image, 200, 450))).toBe(true);
  });

  it('rejects blank pictures, and files that are not pictures', async () => {
    const blank = await drawPicture(file(), { backdrop: WHITE, character: '' });
    await expect(cut(blank)).rejects.toMatchObject({
      code: 'bad_request',
      message: expect.stringContaining('no character'),
    });
    const text = file('txt');
    await writeFile(text, 'hello');
    await expect(cut(text)).rejects.toMatchObject({ code: 'bad_request' });
  });

  it('refuses a busy background, even when forced if there is nothing even about it', async () => {
    const stripes = Array.from(
      { length: 20 },
      (_, i) =>
        `<rect y="${i * 30}" width="400" height="30" fill="hsl(${i * 67}, 80%, ${30 + ((i * 13) % 45)}%)"/>`,
    ).join('');
    const busy = await drawPicture(file(), { backdrop: stripes });
    await expect(cut(busy)).rejects.toThrow(/too busy/);
    await expect(cut(busy, true)).rejects.toThrow(/too busy/);
  });
});

/** A JPEG segment that holds nothing but the orientation tag. */
function exif(orientation: number): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write('II*\0', 'latin1');
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x0112, 10);
  tiff.writeUInt16LE(3, 12);
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt16LE(orientation, 18);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(2 + 6 + tiff.length);
  return Buffer.concat([
    Buffer.from([0xff, 0xe1]),
    length,
    Buffer.from('Exif\0\0', 'latin1'),
    tiff,
  ]);
}
