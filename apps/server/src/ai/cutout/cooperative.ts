import { setImmediate as nextTurn } from 'node:timers/promises';

/** Pixel work that pauses at every `yield`, so one long loop can share the thread. */
export type Steps<T> = Generator<void, T, void>;

const SLICE_MS = 10;

/** Runs to the end, letting the server answer other requests in between. */
export async function runCooperatively<T>(steps: Steps<T>, signal?: AbortSignal): Promise<T> {
  let sliceEnd = performance.now() + SLICE_MS;
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
    if (performance.now() < sliceEnd) continue;
    await nextTurn();
    signal?.throwIfAborted();
    sliceEnd = performance.now() + SLICE_MS;
  }
}
