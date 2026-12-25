import type { Image } from './image';
import { writeOklab } from './oklab';

const MAX_SAMPLES = 3000;
/** Terms of 1, x, y, x², y², xy to fit in each round, and how far off a sample may be (0-255). */
const ROUNDS = [
  { terms: 1, limit: 60 },
  { terms: 3, limit: 45 },
  { terms: 3, limit: 30 },
  { terms: 6, limit: 24 },
  { terms: 6, limit: 20 },
];
const TERMS = 6;
const CHANNELS = 3;
/** Above this chroma the backdrop is a green or blue screen rather than paper. */
const SCREEN_CHROMA = 0.12;
/** Folds and shadows change how bright a screen is, not its hue. */
const SCREEN_LIGHTNESS_WEIGHT = 0.6;

/** A smooth surface through the colours along the picture's border. */
export interface Backdrop {
  /** Writes the expected sRGB colour at a pixel. */
  colourAt(x: number, y: number, out: Float32Array): void;
  /** Share of the border that belongs to the surface. */
  borderShare: number;
  /** Perceptual distance that 95% of the matching border stays within. */
  noise: number;
  isScreen: boolean;
  lightnessWeight: number;
}

export function fitBackdrop(image: Image): Backdrop {
  const samples = sampleBorder(image);
  const count = samples.length / (2 + CHANNELS);
  const start = dominantColour(samples, count);
  let coefficients = new Float64Array(TERMS * CHANNELS);
  start.forEach((value, channel) => {
    coefficients[channel] = value;
  });
  for (const { terms, limit } of ROUNDS) {
    coefficients = fit(samples, count, coefficients, terms, limit) ?? coefficients;
  }

  const { width, height } = image;
  const colourAt = (x: number, y: number, out: Float32Array) =>
    evaluate(coefficients, (2 * x) / width - 1, (2 * y) / height - 1, out);

  const centre = new Float32Array(CHANNELS);
  start.forEach((value, channel) => {
    centre[channel] = value;
  });
  const lab = new Float32Array(CHANNELS);
  writeOklab(centre[0] as number, centre[1] as number, centre[2] as number, lab, 0);
  const isScreen = Math.hypot(lab[1] as number, lab[2] as number) > SCREEN_CHROMA;
  const lightnessWeight = isScreen ? SCREEN_LIGHTNESS_WEIGHT : 1;

  const limit = ROUNDS.at(-1)?.limit ?? 0;
  const expected = new Float32Array(CHANNELS);
  const distances: number[] = [];
  for (let index = 0; index < count; index++) {
    const at = index * (2 + CHANNELS);
    evaluate(coefficients, samples[at] as number, samples[at + 1] as number, expected);
    if (rgbDistance(samples, at + 2, expected) > limit) continue;
    distances.push(labDistance(samples, at + 2, expected, lightnessWeight));
  }
  distances.sort((a, b) => a - b);
  return {
    colourAt,
    borderShare: distances.length / count,
    noise: distances[Math.floor(distances.length * 0.95)] ?? 1,
    isScreen,
    lightnessWeight,
  };
}

/** Pixels along all four sides as x, y (-1 to 1), r, g, b. */
function sampleBorder({ width, height, data }: Image): Float32Array {
  const step = Math.max(1, Math.floor((2 * (width + height)) / MAX_SAMPLES));
  const samples: number[] = [];
  const add = (x: number, y: number) => {
    const at = (y * width + x) * 4;
    samples.push((2 * x) / width - 1, (2 * y) / height - 1);
    samples.push(data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0);
  };
  for (let x = 0; x < width; x += step) {
    add(x, 0);
    add(x, height - 1);
  }
  for (let y = 0; y < height; y += step) {
    add(0, y);
    add(width - 1, y);
  }
  return Float32Array.from(samples);
}

/** Mean of the most common group of similar colours. */
function dominantColour(samples: Float32Array, count: number): [number, number, number] {
  const bins = new Map<number, [count: number, r: number, g: number, b: number]>();
  let best: [number, number, number, number] = [0, 0, 0, 0];
  for (let index = 0; index < count; index++) {
    const at = index * (2 + CHANNELS) + 2;
    const [r = 0, g = 0, b = 0] = samples.subarray(at, at + CHANNELS);
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bin = bins.get(key) ?? [0, 0, 0, 0];
    bin[0]++;
    bin[1] += r;
    bin[2] += g;
    bin[3] += b;
    bins.set(key, bin);
    if (bin[0] > best[0]) best = bin;
  }
  const [total, r, g, b] = best;
  return [Math.round(r / total), Math.round(g / total), Math.round(b / total)];
}

/** Least squares over the samples near the previous surface. Null when they can't decide it. */
function fit(
  samples: Float32Array,
  count: number,
  previous: Float64Array,
  terms: number,
  limit: number,
): Float64Array<ArrayBuffer> | null {
  const width = terms + CHANNELS;
  const matrix = Array.from({ length: terms }, () => new Float64Array(width));
  const expected = new Float32Array(CHANNELS);
  for (let index = 0; index < count; index++) {
    const at = index * (2 + CHANNELS);
    const x = samples[at] as number;
    const y = samples[at + 1] as number;
    evaluate(previous, x, y, expected);
    if (rgbDistance(samples, at + 2, expected) > limit) continue;
    const row = [1, x, y, x * x, y * y, x * y];
    for (let i = 0; i < terms; i++) {
      const equation = matrix[i] as Float64Array;
      const factor = row[i] as number;
      for (let j = 0; j < terms; j++) equation[j] = (equation[j] ?? 0) + factor * (row[j] ?? 0);
      for (let channel = 0; channel < CHANNELS; channel++) {
        const target = terms + channel;
        equation[target] = (equation[target] ?? 0) + factor * (samples[at + 2 + channel] ?? 0);
      }
    }
  }
  if (!solve(matrix, terms, count * 1e-3)) return null;
  const result = new Float64Array(TERMS * CHANNELS);
  matrix.forEach((equation, term) => {
    result.set(equation.subarray(terms), term * CHANNELS);
  });
  return result;
}

/** Gauss-Jordan elimination in place. `ridge` keeps bends flat where the samples say little. */
function solve(matrix: Float64Array[], size: number, ridge: number): boolean {
  for (let i = 1; i < size; i++) {
    const row = matrix[i] as Float64Array;
    row[i] = (row[i] ?? 0) + ridge;
  }
  for (let column = 0; column < size; column++) {
    let pivot = column;
    for (let i = column + 1; i < size; i++) {
      if (Math.abs(matrix[i]?.[column] ?? 0) > Math.abs(matrix[pivot]?.[column] ?? 0)) pivot = i;
    }
    const row = matrix[pivot] as Float64Array;
    const lead = row[column] ?? 0;
    if (Math.abs(lead) < 1e-9) return false;
    matrix[pivot] = matrix[column] as Float64Array;
    matrix[column] = row;
    for (let j = 0; j < row.length; j++) row[j] = (row[j] ?? 0) / lead;
    for (let i = 0; i < size; i++) {
      const other = matrix[i] as Float64Array;
      const factor = other[column] ?? 0;
      if (i === column || factor === 0) continue;
      for (let j = 0; j < other.length; j++) other[j] = (other[j] ?? 0) - factor * (row[j] ?? 0);
    }
  }
  return true;
}

function evaluate(coefficients: Float64Array, x: number, y: number, out: Float32Array): void {
  for (let channel = 0; channel < CHANNELS; channel++) {
    const at = (term: number) => coefficients[term * CHANNELS + channel] as number;
    const value = at(0) + at(1) * x + at(2) * y + at(3) * x * x + at(4) * y * y + at(5) * x * y;
    out[channel] = Math.max(0, Math.min(255, value));
  }
}

function rgbDistance(samples: Float32Array, at: number, colour: Float32Array): number {
  return Math.hypot(
    (samples[at] as number) - (colour[0] as number),
    (samples[at + 1] as number) - (colour[1] as number),
    (samples[at + 2] as number) - (colour[2] as number),
  );
}

const pair = new Float32Array(2 * CHANNELS);

function labDistance(
  samples: Float32Array,
  at: number,
  colour: Float32Array,
  lightnessWeight: number,
): number {
  const [r = 0, g = 0, b = 0] = samples.subarray(at, at + CHANNELS);
  writeOklab(r, g, b, pair, 0);
  const [er = 0, eg = 0, eb = 0] = colour;
  writeOklab(Math.round(er), Math.round(eg), Math.round(eb), pair, CHANNELS);
  return Math.hypot(
    ((pair[0] as number) - (pair[3] as number)) * lightnessWeight,
    (pair[1] as number) - (pair[4] as number),
    (pair[2] as number) - (pair[5] as number),
  );
}
