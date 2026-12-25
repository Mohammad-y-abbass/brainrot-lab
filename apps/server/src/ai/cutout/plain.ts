import { type Backdrop, fitBackdrop } from './backdrop';
import type { Steps } from './cooperative';
import type { Image } from './image';
import { dropIslands } from './islands';
import { writeOklab } from './oklab';

/** The backdrop's colour changes slowly, so one value per block of pixels is enough. */
const BLOCK = 16;
/** Blends between subject and backdrop are at most this many pixels wide. */
const EDGE_DEPTH = 6;
/** How far compression noise around the subject reaches. JPEG works in blocks of 8. */
const RINGING_DEPTH = 8;
/** Spots a few pixels from the subject are spotless in a drawing, and speckled in a JPEG. */
const SPECKLE_PROBES = [4, 5, 6, 7];
const SPECKLE = 0.006;
const MIN_SPECKLED_SHARE = 0.2;
/** How much closer to the subject's colour a pixel must be to count as less blended (0-255). */
const CLIMB = 4;
const SPECKLED_CLIMB = 16;
/** Opacity from which a pixel is simply solid. */
const SOLID = 0.97;
const SPECKLED_SOLID = 0.85;
/** Narrow gaps between fingers or legs are small. A white shirt behind an open outline is not. */
const MAX_POCKET_SHARE = 0.002;
const MIN_ISLAND_SHARE = 0.002;
const PIXELS_PER_STEP = 30_000;

const SUBJECT = 0;
const BACKDROP = 1;

export interface PlainCutout {
  image: Image;
  backdrop: Backdrop;
  /** Share of the picture that was kept. */
  coverage: number;
}

/** Removes a backdrop of one colour by flooding it from the picture's border. */
export function* removePlainBackdrop(source: Image): Steps<PlainCutout> {
  const { width, height } = source;
  const backdrop = fitBackdrop(source);
  const distance = yield* measureDistance(source, backdrop);
  const { labels, isSpeckled } = yield* floodBackdrop(source, distance, backdrop);
  const data = source.data.slice();
  let kept = 0;
  for (let pixel = 0; pixel < labels.length; pixel++) {
    if (pixel % PIXELS_PER_STEP === 0) yield;
    if (labels[pixel] === BACKDROP) data[pixel * 4 + 3] = 0;
    else kept++;
  }
  yield* softenEdges(source, data, { labels, isSpeckled }, distance, backdrop);
  yield* dropIslands(data, width, height, MIN_ISLAND_SHARE);
  return { image: { width, height, data }, backdrop, coverage: kept / labels.length };
}

/** Distance from the backdrop up to which a pixel certainly belongs to it. */
const toleranceOf = ({ noise }: Backdrop) => Math.min(0.08, Math.max(0.03, 0.02 + noise * 2));

/** Perceptual distance of every pixel from the backdrop behind it. */
function* measureDistance(image: Image, backdrop: Backdrop): Steps<Float32Array> {
  const { width, height, data } = image;
  const columns = Math.ceil(width / BLOCK);
  const expected = new Float32Array(columns * 3);
  const colour = new Float32Array(3);
  const lab = new Float32Array(3);
  const weight = backdrop.lightnessWeight;
  const distance = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    if (y % BLOCK === 0) {
      for (let column = 0; column < columns; column++) {
        backdrop.colourAt((column + 0.5) * BLOCK, y + BLOCK / 2, colour);
        const [r = 0, g = 0, b = 0] = colour;
        writeOklab(Math.round(r), Math.round(g), Math.round(b), expected, column * 3);
      }
    }
    for (let x = 0, pixel = y * width; x < width; x++, pixel++) {
      const at = pixel * 4;
      writeOklab(data[at] as number, data[at + 1] as number, data[at + 2] as number, lab, 0);
      const block = ((x / BLOCK) | 0) * 3;
      const l = ((lab[0] as number) - (expected[block] as number)) * weight;
      const a = (lab[1] as number) - (expected[block + 1] as number);
      const b = (lab[2] as number) - (expected[block + 2] as number);
      distance[pixel] = Math.sqrt(l * l + a * a + b * b);
    }
    yield;
  }
  return distance;
}

interface Flooded {
  labels: Uint8Array;
  /** The picture has JPEG noise around the subject. */
  isSpeckled: boolean;
}

function* floodBackdrop(
  { width, height }: Image,
  distance: Float32Array,
  backdrop: Backdrop,
): Steps<Flooded> {
  const tolerance = toleranceOf(backdrop);
  const size = width * height;
  const similar = new Uint8Array(size);
  for (let pixel = 0; pixel < size; pixel++) {
    if (pixel % PIXELS_PER_STEP === 0) yield;
    if ((distance[pixel] as number) < tolerance) similar[pixel] = 1;
  }
  // Flooding with a wide brush keeps it out of white areas behind small gaps in an outline.
  const gap = Math.round(Math.max(width, height) / 500);
  const open = yield* shrink(similar, width, height, gap);

  const labels = new Uint8Array(size);
  const queue = new Int32Array(size);
  let length = 0;
  const seed = (pixel: number) => {
    if (!open[pixel] || labels[pixel]) return false;
    labels[pixel] = BACKDROP;
    queue[length++] = pixel;
    return true;
  };
  if (backdrop.isScreen) {
    // Nobody wears the screen's own colour, so gaps between arms and body are backdrop too.
    for (let pixel = 0; pixel < size; pixel++) seed(pixel);
  } else {
    for (let x = 0; x < width; x++) seed(x);
    for (let y = 1; y < height; y++) {
      seed(y * width);
      seed(y * width + width - 1);
    }
    // A shirt cut off by the bottom edge touches the border as well. Only go in from the corners.
    const bottom = (height - 1) * width;
    for (let x = 1; x < width && seed(bottom + x); x++);
    for (let x = width - 2; x > 0 && seed(bottom + x); x--);
  }
  for (let next = 0; next < length; next++) {
    if (next % PIXELS_PER_STEP === 0) yield;
    const pixel = queue[next] as number;
    const x = pixel % width;
    if (x > 0) seed(pixel - 1);
    if (x < width - 1) seed(pixel + 1);
    if (pixel >= width) seed(pixel - width);
    if (pixel < size - width) seed(pixel + width);
  }

  const reclaim = (limit: number, depth: number) =>
    grow(labels, width, height, depth, (pixel) => (distance[pixel] as number) < limit);
  yield* reclaim(tolerance, gap + 1);
  yield* fillPockets(labels, similar, width, height);
  const isSpeckled = yield* findSpeckles(labels, distance, width, height);
  if (isSpeckled) yield* reclaim(tolerance * 2, RINGING_DEPTH);
  return { labels, isSpeckled };
}

/** Clears every pixel that has an empty one within `radius`. The picture's edge doesn't count. */
function* shrink(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Steps<Uint8Array> {
  let current = mask;
  for (let round = 0; round < radius; round++) {
    const next = new Uint8Array(current.length);
    for (let y = 0; y < height; y++) {
      const up = y > 0 ? -width : 0;
      const down = y < height - 1 ? width : 0;
      for (let x = 0, pixel = y * width; x < width; x++, pixel++) {
        const left = x > 0 ? -1 : 0;
        const right = x < width - 1 ? 1 : 0;
        next[pixel] =
          (current[pixel] as number) &
          (current[pixel + left] as number) &
          (current[pixel + right] as number) &
          (current[pixel + up] as number) &
          (current[pixel + down] as number);
      }
      yield;
    }
    current = next;
  }
  return current;
}

/** Adds small backdrop-coloured areas that the wide brush could not get into. */
function* fillPockets(
  labels: Uint8Array,
  similar: Uint8Array,
  width: number,
  height: number,
): Steps<void> {
  const maxSize = labels.length * MAX_POCKET_SHARE;
  const seen = new Uint8Array(labels.length);
  for (const start of yield* findRim(labels, width, height)) {
    if (!similar[start] || seen[start]) continue;
    seen[start] = 1;
    const pocket = [start];
    for (let next = 0; next < pocket.length; next++) {
      if (next % 1000 === 0) yield;
      forNeighbours(pocket[next] as number, width, labels.length, (other) => {
        if (seen[other] || !similar[other] || labels[other] === BACKDROP) return;
        seen[other] = 1;
        pocket.push(other);
      });
    }
    if (pocket.length > maxSize) continue;
    for (const pixel of pocket) labels[pixel] = BACKDROP;
  }
}

function* findSpeckles(
  labels: Uint8Array,
  distance: Float32Array,
  width: number,
  height: number,
): Steps<boolean> {
  let probes = 0;
  let speckled = 0;
  for (const pixel of yield* findRim(labels, width, height)) {
    for (const reach of SPECKLE_PROBES) {
      for (const offset of [-reach, reach, -reach * width, reach * width]) {
        const probe = pixel + offset;
        if (labels[probe] !== BACKDROP) continue;
        probes++;
        if ((distance[probe] as number) > SPECKLE) speckled++;
      }
    }
  }
  return speckled > probes * MIN_SPECKLED_SHARE;
}

/** Extends the backdrop by up to `depth` pixels wherever `accepts` agrees. */
function* grow(
  labels: Uint8Array,
  width: number,
  height: number,
  depth: number,
  accepts: (pixel: number) => boolean,
): Steps<void> {
  let layer = yield* findRim(labels, width, height);
  for (let round = 0; round < depth && layer.length > 0; round++) {
    const next: number[] = [];
    for (const pixel of layer) {
      if (labels[pixel] === BACKDROP || !accepts(pixel)) continue;
      labels[pixel] = BACKDROP;
      forNeighbours(pixel, width, labels.length, (other) => {
        if (labels[other] === SUBJECT) next.push(other);
      });
    }
    layer = next;
    yield;
  }
}

/** Subject pixels that touch the backdrop. */
function* findRim(labels: Uint8Array, width: number, height: number): Steps<number[]> {
  const rim: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0, pixel = y * width; x < width; x++, pixel++) {
      if (labels[pixel] === BACKDROP) continue;
      if (
        (x > 0 && labels[pixel - 1] === BACKDROP) ||
        (x < width - 1 && labels[pixel + 1] === BACKDROP) ||
        (y > 0 && labels[pixel - width] === BACKDROP) ||
        (y < height - 1 && labels[pixel + width] === BACKDROP)
      ) {
        rim.push(pixel);
      }
    }
    yield;
  }
  return rim;
}

function forNeighbours(
  pixel: number,
  width: number,
  size: number,
  visit: (other: number) => void,
): void {
  const x = pixel % width;
  const from = x > 0 ? -1 : 0;
  const to = x < width - 1 ? 1 : 0;
  for (let dy = -width; dy <= width; dy += width) {
    for (let dx = from; dx <= to; dx++) {
      const other = pixel + dy + dx;
      if (other !== pixel && other >= 0 && other < size) visit(other);
    }
  }
}

/**
 * Finds how much backdrop shows through each edge pixel, and gives it the subject's own colour so
 * no halo is left. Works inwards layer by layer, and stops where the subject is solid.
 */
function* softenEdges(
  source: Image,
  out: Uint8Array,
  { labels, isSpeckled }: Flooded,
  distance: Float32Array,
  backdrop: Backdrop,
): Steps<void> {
  const { width, height, data } = source;
  const size = width * height;
  const tolerance = toleranceOf(backdrop);
  const behind = new Float32Array(3);
  const contrast = (pixel: number) => {
    const at = pixel * 4;
    return Math.hypot(
      (data[at] as number) - (behind[0] as number),
      (data[at + 1] as number) - (behind[1] as number),
      (data[at + 2] as number) - (behind[2] as number),
    );
  };
  const queued = new Uint8Array(size);
  let layer = yield* findRim(labels, width, height);
  for (const pixel of layer) queued[pixel] = 1;

  for (let depth = 0; depth < EDGE_DEPTH && layer.length > 0; depth++) {
    const next: number[] = [];
    for (const [index, pixel] of layer.entries()) {
      if (index % 1000 === 0) yield;
      backdrop.colourAt(pixel % width, (pixel / width) | 0, behind);
      const solid = climb(pixel, contrast, labels, width, isSpeckled ? SPECKLED_CLIMB : CLIMB);
      const at = pixel * 4;
      let alpha = solid === pixel ? 1 : opacity(data, at, solid * 4, behind);
      // Faint marks beside the backdrop are compression noise rather than subject.
      if (depth < 3) alpha *= smoothstep(tolerance, tolerance * 2, distance[pixel] as number);
      if (alpha > (isSpeckled ? SPECKLED_SOLID : SOLID)) continue;
      if (solid !== pixel) out.set(data.subarray(solid * 4, solid * 4 + 3), at);
      out[at + 3] = Math.round(alpha * 255);
      forNeighbours(pixel, width, size, (other) => {
        if (queued[other] || labels[other] === BACKDROP) return;
        queued[other] = 1;
        next.push(other);
      });
    }
    layer = next;
  }
}

/** Walks from a blended pixel to where the subject's colour stops getting clearer. */
function climb(
  start: number,
  contrast: (pixel: number) => number,
  labels: Uint8Array,
  width: number,
  minGain: number,
): number {
  let current = start;
  let height = contrast(start);
  for (let step = 0; step < EDGE_DEPTH; step++) {
    let best = current;
    let bestHeight = height * 1.06 + minGain;
    forNeighbours(current, width, labels.length, (other) => {
      if (labels[other] === BACKDROP) return;
      const otherHeight = contrast(other);
      if (otherHeight > bestHeight) {
        best = other;
        bestHeight = otherHeight;
      }
    });
    if (best === current) break;
    current = best;
    height = bestHeight;
  }
  return current;
}

/** Position of a colour between backdrop and subject. 1 when it isn't a blend of those two. */
function opacity(data: Uint8Array, at: number, solidAt: number, behind: Float32Array): number {
  let along = 0;
  let range = 0;
  for (let channel = 0; channel < 3; channel++) {
    const base = behind[channel] as number;
    const reach = (data[solidAt + channel] as number) - base;
    along += ((data[at + channel] as number) - base) * reach;
    range += reach * reach;
  }
  const share = along / range;
  let miss = 0;
  for (let channel = 0; channel < 3; channel++) {
    const base = behind[channel] as number;
    const blended = base + ((data[solidAt + channel] as number) - base) * share;
    miss += ((data[at + channel] as number) - blended) ** 2;
  }
  if (Math.sqrt(miss) > 12 + 0.2 * Math.sqrt(range)) return 1;
  return Math.max(0, Math.min(1, share));
}

function smoothstep(from: number, to: number, value: number): number {
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
}
