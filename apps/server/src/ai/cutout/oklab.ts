/** OKLab colour, where distances match what people see. Tables make it cheap per pixel. */

const LINEAR = Float32Array.from({ length: 256 }, (_, value) => {
  const share = value / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
});

const CBRT_STEPS = 4096;
const CBRT = Float32Array.from({ length: CBRT_STEPS + 2 }, (_, step) =>
  Math.cbrt(step / CBRT_STEPS),
);

function cbrt(value: number): number {
  const position = value * CBRT_STEPS;
  const step = position | 0;
  const low = CBRT[step] as number;
  return low + ((CBRT[step + 1] as number) - low) * (position - step);
}

/** Writes L, a and b to `out` at `offset`. Channels are 0 to 255. */
export function writeOklab(
  red: number,
  green: number,
  blue: number,
  out: Float32Array,
  offset: number,
): void {
  const r = LINEAR[red] as number;
  const g = LINEAR[green] as number;
  const b = LINEAR[blue] as number;
  const l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  out[offset] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  out[offset + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  out[offset + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
}
