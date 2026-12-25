import { type FontName, fontMetrics } from './fonts';
import type { TimedWord } from './timeline';

const MAX_ROWS = 3;

export interface PlacedWord extends TimedWord {
  /** Centre of the word, in pixels. y is where libass must put the middle of its line box. */
  x: number;
  y: number;
  /** Middle of the capital letters. */
  capY: number;
  width: number;
}

export interface CaptionLayout {
  font: FontName;
  /** Font size as the ASS format counts it. */
  fontSize: number;
  em: number;
  /** Every word with its place, or null when our fonts lack a character and libass must lay out. */
  placed: PlacedWord[] | null;
  /** Words per row, as text for libass. */
  rows: TimedWord[][];
  width: number;
  height: number;
  centerY: number;
}

export interface CaptionBox {
  centerX: number;
  /** Where the middle should be. Tall captions move away from the frame edges. */
  centerY: number;
  maxWidth: number;
  top: number;
  bottom: number;
}

export interface TextSpec {
  /** The first of these that has every character is used. */
  fonts: readonly [FontName, ...FontName[]];
  em: number;
  /** Space between words and between rows, for a 1 px em. */
  wordGap: number;
  rowHeight: number;
}

/** Breaks a caption into balanced rows and shrinks it until it fits the box. */
export function layoutCaption(words: TimedWord[], spec: TextSpec, box: CaptionBox): CaptionLayout {
  const covers = (name: FontName) =>
    words.every(({ word }) => fontMetrics(name).measure(word) !== null);
  const covering = spec.fonts.find(covers);
  const font = covering ?? spec.fonts[0];
  const metrics = fontMetrics(font);
  const exact = words.map(({ word }) => metrics.measure(word));
  const widths = words.map(({ word }, index) => exact[index] ?? estimateWidth(word));
  const gaps = words.map(({ glued }) => (glued ? 0 : spec.wordGap));
  const rowWidth = (from: number, to: number) => {
    let width = 0;
    for (let i = from; i < to; i++) width += (widths[i] ?? 0) + (i > from ? (gaps[i] ?? 0) : 0);
    return width;
  };

  const { breaks, widest } = chooseRows(words.length, rowWidth, box.maxWidth / spec.em);
  const em = Math.min(spec.em, box.maxWidth / widest);
  const rows = breaks.map((from, index) => ({ from, to: breaks[index + 1] ?? words.length }));
  const height = rows.length * spec.rowHeight * em;
  const lowest = box.bottom - height / 2;
  const centerY = Math.max(box.top + height / 2, Math.min(box.centerY, lowest));

  const placed = rows.flatMap(({ from, to }, row) => {
    const capY = centerY + (row - (rows.length - 1) / 2) * spec.rowHeight * em;
    let left = box.centerX - (rowWidth(from, to) * em) / 2;
    return words.slice(from, to).map((word, offset): PlacedWord => {
      const width = (widths[from + offset] ?? 0) * em;
      if (offset > 0) left += (gaps[from + offset] ?? 0) * em;
      const x = left + width / 2;
      left += width;
      return { ...word, x, y: capY + metrics.capCenter * em, capY, width };
    });
  });
  return {
    font,
    fontSize: em * metrics.lineHeight,
    em,
    placed: covering ? placed : null,
    rows: rows.map(({ from, to }) => words.slice(from, to)),
    width: widest * em,
    height,
    centerY,
  };
}

/** The fewest rows that fit without shrinking, each about as wide as the others. */
function chooseRows(
  count: number,
  rowWidth: (from: number, to: number) => number,
  maxWidth: number,
): { breaks: number[]; widest: number } {
  let best = { breaks: [0], widest: rowWidth(0, count) };
  for (let rows = 2; rows <= Math.min(MAX_ROWS, count) && best.widest > maxWidth; rows++) {
    best = balance(0, count, rows, rowWidth);
  }
  return best;
}

function balance(
  from: number,
  count: number,
  rows: number,
  rowWidth: (from: number, to: number) => number,
): { breaks: number[]; widest: number } {
  if (rows === 1) return { breaks: [from], widest: rowWidth(from, count) };
  let best = { breaks: [from], widest: Number.POSITIVE_INFINITY };
  for (let next = from + 1; next <= count - rows + 1; next++) {
    const rest = balance(next, count, rows - 1, rowWidth);
    const widest = Math.max(rowWidth(from, next), rest.widest);
    if (widest < best.widest) best = { breaks: [from, ...rest.breaks], widest };
  }
  return best;
}

/** Rough width for scripts drawn with a system font we cannot measure. */
function estimateWidth(text: string): number {
  let width = 0;
  for (const character of text) {
    if (/\p{Mark}/u.test(character)) continue;
    width += /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/.test(character)
      ? 1.05
      : 0.62;
  }
  return width;
}
