import { createStore, type StoreApi } from 'zustand';
import { type Segment, wordIndexAt } from './timing';

export interface PlaybackState {
  segments: Segment[];
  /** Seconds from the start of the video. */
  time: number;
  playing: boolean;
  duration: number;
}

export interface Playback extends StoreApi<PlaybackState> {
  setSegments: (segments: Segment[]) => void;
  /** Plays from the current time, or from the start when at the end. */
  play: () => void;
  pause: () => void;
  seek: (time: number) => void;
  /** Plays one line. `duration` stretches it to the length of a real voice clip. */
  playLine: (lineId: string, duration?: number) => void;
  /** Shows the start of a line, or its last words, without playing it. */
  showLine: (lineId: string, at?: 'start' | 'end') => void;
}

export function segmentAt(segments: readonly Segment[], time: number): Segment | undefined {
  return segments.find((segment) => time < segment.end) ?? segments.at(-1);
}

export function currentWord(state: PlaybackState): { segment: Segment; word: number } | null {
  const segment = segmentAt(state.segments, state.time);
  if (!segment) return null;
  return { segment, word: wordIndexAt(segment.words, state.time - segment.start) };
}

const JUST_INSIDE = 0.001;

export function createPlayback(): Playback {
  const store = createStore<PlaybackState>(() => ({
    segments: [],
    time: 0,
    playing: false,
    duration: 0,
  }));
  let frame = 0;

  const pause = () => {
    cancelAnimationFrame(frame);
    if (store.getState().playing) store.setState({ playing: false });
  };

  const run = (from: number, to: number, rate = 1) => {
    pause();
    store.setState({ time: from, playing: true });
    let last = performance.now();
    const tick = (now: number) => {
      const time = store.getState().time + ((now - last) / 1000) * rate;
      last = now;
      if (time >= to) {
        store.setState({ time: to - JUST_INSIDE, playing: false });
        return;
      }
      store.setState({ time });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  const find = (lineId: string) =>
    store.getState().segments.find((segment) => segment.lineId === lineId);

  return Object.assign(store, {
    pause,
    setSegments: (segments: Segment[]) => {
      const { time, playing, segments: before } = store.getState();
      const duration = segments.at(-1)?.end ?? 0;
      const shown = segmentAt(before, time);
      const same = shown && segments.find((segment) => segment.lineId === shown.lineId);
      let next = Math.min(time, Math.max(0, duration - JUST_INSIDE));
      if (!playing && shown && same) {
        // Keep showing the same line. At its end, follow the words as they are typed.
        const atEnd = shown.end - time < 0.05;
        next = atEnd
          ? same.end - JUST_INSIDE
          : Math.min(same.start + Math.max(0, time - shown.start), same.end - JUST_INSIDE);
      }
      store.setState({ segments, duration, time: next });
    },
    play: () => {
      const { time, duration } = store.getState();
      if (duration > 0) run(duration - time < 0.05 ? 0 : time, duration);
    },
    seek: (time: number) => {
      pause();
      store.setState({ time: Math.max(0, Math.min(time, store.getState().duration)) });
    },
    playLine: (lineId: string, duration?: number) => {
      const segment = find(lineId);
      if (!segment) return;
      const length = segment.end - segment.start;
      run(segment.start, segment.end, duration ? length / duration : 1);
    },
    showLine: (lineId: string, at: 'start' | 'end' = 'start') => {
      const segment = find(lineId);
      pause();
      if (segment)
        store.setState({ time: at === 'start' ? segment.start : segment.end - JUST_INSIDE });
    },
  });
}
