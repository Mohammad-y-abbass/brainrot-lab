export interface Step {
  /** Seconds. */
  at: number;
  value: number;
}

export const round = (value: number, digits = 3) => Number(value.toFixed(digits));

/**
 * An FFmpeg expression for a value that jumps at given times. Built as a balanced tree, so
 * thousands of steps (every mouth movement of a long script) cost a handful of comparisons a frame.
 */
export function stepExpression(steps: Step[], before: number, clock = 't'): string {
  const build = (low: number, high: number): string => {
    if (low === high) return String(round(steps[low - 1]?.value ?? before));
    const middle = (low + high + 1) >> 1;
    const at = round(steps[middle - 1]?.at ?? 0);
    return `if(lt(${clock},${at}),${build(low, middle - 1)},${build(middle, high)})`;
  };
  return build(0, steps.length);
}

/** 1 inside any of the spans, 0 outside. Spans are in order and do not overlap. */
export function insideExpression(spans: { start: number; end: number }[]): string {
  const steps = spans.flatMap(({ start, end }, index) => {
    const touchesNext = (spans[index + 1]?.start ?? Number.POSITIVE_INFINITY) <= end;
    return touchesNext
      ? [{ at: start, value: 1 }]
      : [
          { at: start, value: 1 },
          { at: end, value: 0 },
        ];
  });
  return stepExpression(steps, 0);
}
