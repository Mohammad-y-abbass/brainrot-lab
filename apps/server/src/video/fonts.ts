import { readFileSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

/** Keys are the family names FFmpeg's subtitle renderer looks for. */
const FONT_FILES = {
  'Montserrat Black': '@expo-google-fonts/montserrat/900Black/Montserrat_900Black.ttf',
  'Montserrat ExtraBold': '@expo-google-fonts/montserrat/800ExtraBold/Montserrat_800ExtraBold.ttf',
  'Montserrat SemiBold': '@expo-google-fonts/montserrat/600SemiBold/Montserrat_600SemiBold.ttf',
  Anton: '@expo-google-fonts/anton/400Regular/Anton_400Regular.ttf',
  Bangers: '@expo-google-fonts/bangers/400Regular/Bangers_400Regular.ttf',
} as const;

export type FontName = keyof typeof FONT_FILES;

export interface FontMetrics {
  /** ASS font sizes measure ascent plus descent. This is that height for a 1 px em. */
  lineHeight: number;
  /** Distance from the middle of the line box up to the middle of the capitals, for a 1 px em. */
  capCenter: number;
  /** Width for a 1 px em, or null when the font lacks a character. */
  measure(text: string): number | null;
}

const cache = new Map<FontName, FontMetrics>();

export function fontMetrics(name: FontName): FontMetrics {
  let metrics = cache.get(name);
  if (!metrics) {
    metrics = parseFont(readFileSync(require.resolve(FONT_FILES[name])));
    cache.set(name, metrics);
  }
  return metrics;
}

/** Copies the caption fonts into one folder that libass can scan. */
export async function installFonts(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
  await Promise.all(
    Object.values(FONT_FILES).map((file) =>
      copyFile(require.resolve(file), path.join(dir, path.basename(file))),
    ),
  );
}

/** Reads the few TrueType tables needed to lay out a line of text. */
function parseFont(font: Buffer): FontMetrics {
  const tables = new Map<string, number>();
  for (let i = 0; i < font.readUInt16BE(4); i++) {
    const record = 12 + i * 16;
    tables.set(font.toString('latin1', record, record + 4), font.readUInt32BE(record + 8));
  }
  const table = (tag: string) => {
    const offset = tables.get(tag);
    if (offset === undefined) throw new Error(`Font has no ${tag} table.`);
    return offset;
  };
  const unitsPerEm = font.readUInt16BE(table('head') + 18);
  const metricCount = font.readUInt16BE(table('hhea') + 34);
  const hmtx = table('hmtx');
  const ascent = font.readUInt16BE(table('OS/2') + 74);
  const descent = font.readUInt16BE(table('OS/2') + 76);
  const capHeight = font.readInt16BE(table('OS/2') + 88);
  const glyphOf = readCharacterMap(font, table('cmap'));

  return {
    lineHeight: (ascent + descent) / unitsPerEm,
    capCenter: (capHeight / 2 - (ascent - descent) / 2) / unitsPerEm,
    measure(text) {
      let width = 0;
      for (const character of text) {
        const glyph = glyphOf(character.codePointAt(0) ?? 0);
        if (glyph === 0) return null;
        width += font.readUInt16BE(hmtx + Math.min(glyph, metricCount - 1) * 4);
      }
      return width / unitsPerEm;
    },
  };
}

/** Supports cmap format 4, which every font we ship has. Covers the Basic Multilingual Plane. */
function readCharacterMap(font: Buffer, cmap: number): (codePoint: number) => number {
  let subtable = 0;
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const offset = cmap + font.readUInt32BE(cmap + 8 + i * 8);
    if (font.readUInt16BE(offset) === 4) subtable = offset;
  }
  if (subtable === 0) throw new Error('Font has no format 4 character map.');

  const segments = font.readUInt16BE(subtable + 6) / 2;
  const ends = subtable + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const rangeOffsets = deltas + segments * 2;
  return (codePoint) => {
    for (let i = 0; i < segments; i++) {
      if (codePoint > font.readUInt16BE(ends + i * 2)) continue;
      const start = font.readUInt16BE(starts + i * 2);
      if (codePoint < start) return 0;
      const delta = font.readUInt16BE(deltas + i * 2);
      const rangeOffset = font.readUInt16BE(rangeOffsets + i * 2);
      if (rangeOffset === 0) return (codePoint + delta) & 0xffff;
      const glyph = font.readUInt16BE(rangeOffsets + i * 2 + rangeOffset + (codePoint - start) * 2);
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
    }
    return 0;
  };
}
