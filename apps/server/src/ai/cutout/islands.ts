import type { Steps } from './cooperative';

const VISIBLE = 16;
const POPS_PER_STEP = 30_000;

/** Makes connected specks see-through when they are tiny next to the largest piece. */
export function* dropIslands(
  data: Uint8Array,
  width: number,
  height: number,
  minShare: number,
): Steps<void> {
  const size = width * height;
  const seen = new Uint8Array(size);
  // Every visible pixel once, grouped by piece.
  const order = new Int32Array(size);
  const starts: number[] = [];
  let length = 0;
  for (let first = 0; first < size; first++) {
    if (first % POPS_PER_STEP === 0) yield;
    if (seen[first] || (data[first * 4 + 3] as number) < VISIBLE) continue;
    starts.push(length);
    seen[first] = 1;
    order[length] = first;
    let next = length++;
    while (next < length) {
      if (next % POPS_PER_STEP === 0) yield;
      const pixel = order[next++] as number;
      const x = pixel % width;
      const fromX = x > 0 ? -1 : 0;
      const toX = x < width - 1 ? 1 : 0;
      for (let dy = -width; dy <= width; dy += width) {
        for (let dx = fromX; dx <= toX; dx++) {
          const other = pixel + dy + dx;
          if (other < 0 || other >= size || seen[other]) continue;
          if ((data[other * 4 + 3] as number) < VISIBLE) continue;
          seen[other] = 1;
          order[length++] = other;
        }
      }
    }
  }
  const sizes = starts.map((start, index) => (starts[index + 1] ?? length) - start);
  const minSize = Math.max(0, ...sizes) * minShare;
  for (const [index, start] of starts.entries()) {
    const pieceSize = sizes[index] as number;
    if (pieceSize >= minSize) continue;
    for (let i = start; i < start + pieceSize; i++) data[(order[i] as number) * 4 + 3] = 0;
  }
}
