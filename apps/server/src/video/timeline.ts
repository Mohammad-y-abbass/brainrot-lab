import type { WordTiming } from '@brainrot-lab/shared';
import type { Scene, SceneLine } from './types';

/** Seconds the last frame lingers after the last word. */
const TAIL = 0.7;
export const ZOOM_SECONDS = 1.3;
export const SHAKE_SECONDS = 0.6;

export interface Span {
  start: number;
  end: number;
}

export interface TimedWord extends WordTiming {
  /** Follows the previous word without a space, as in Japanese, Chinese and Thai. */
  glued: boolean;
}

export interface TimedLine extends Span {
  characterId: string;
  text: string;
  emphasis: boolean;
  audioPath: string;
  /** Absolute times, in order, inside the line and never overlapping. */
  words: TimedWord[];
}

export interface Timeline {
  lines: TimedLine[];
  zooms: Span[];
  shakes: Span[];
  duration: number;
}

/** Decides when everything happens. All times are seconds from the start of the video. */
export function buildTimeline({
  lines: sceneLines,
  settings,
}: Pick<Scene, 'lines' | 'settings'>): Timeline {
  const { effects, lineGap } = settings;
  const lines: TimedLine[] = [];
  let cursor = 0;
  for (const line of sceneLines) {
    const { characterId, text, emphasis, audioPath } = line;
    const span = { start: cursor, end: cursor + line.duration };
    lines.push({ ...span, characterId, text, emphasis, audioPath, words: wordTimes(line, cursor) });
    cursor = span.end + lineGap;
  }
  const duration = (lines.at(-1)?.end ?? 0) + TAIL;
  const emphasised = lines.filter((line) => line.emphasis);
  const zoomed = lines.filter((line, index) => index === 0 || line.emphasis);
  const effectSpans = (from: TimedLine[], seconds: number) =>
    from.map(({ start }) => ({ start, end: Math.min(start + seconds, duration) }));
  return {
    lines,
    zooms: effects.punchZoom ? effectSpans(zoomed, ZOOM_SECONDS) : [],
    shakes: effects.shake ? effectSpans(emphasised, SHAKE_SECONDS) : [],
    duration,
  };
}

/** Shifts word timings to the video clock, and marks words that have no space before them. */
function wordTimes({ text, words }: SceneLine, offset: number): TimedWord[] {
  let cursor = 0;
  return words.map(({ word, start, end }) => {
    const index = Math.max(cursor, text.indexOf(word, cursor));
    const glued = cursor > 0 && index === cursor;
    cursor = index + word.length;
    return { word, start: offset + start, end: offset + end, glued };
  });
}
