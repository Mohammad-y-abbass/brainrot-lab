import {
  countWords,
  estimateDuration,
  type ScriptLine,
  segmentWords,
  type WordTiming,
} from '@brainrot-lab/shared';

export interface CaptionWord extends WordTiming {
  /** Follows the word before without a space, as in Japanese, Chinese and Thai. */
  glued: boolean;
}

export interface Segment {
  lineId: string;
  characterId: string;
  /** Seconds from the start of the video. */
  start: number;
  end: number;
  words: CaptionWord[];
}

/** Spreads the words over the clip by length, the way speech roughly does. */
export function wordTimings(text: string, duration: number): CaptionWord[] {
  const words = segmentWords(text);
  const weights = words.map((word) => word.length + 2 + (/[.,!?;:…]$/.test(word) ? 3 : 0));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let time = 0;
  let cursor = 0;
  return words.map((word, index) => {
    const start = time;
    const at = Math.max(cursor, text.indexOf(word, cursor));
    const glued = index > 0 && at === cursor;
    cursor = at + word.length;
    time += ((weights[index] ?? 0) / total) * duration;
    return { word, start, end: time, glued };
  });
}

/** Lines with text, laid out one after another at an estimated speaking rate. */
export function buildSegments(lines: readonly ScriptLine[], lineGap: number): Segment[] {
  const segments: Segment[] = [];
  let time = 0;
  for (const line of lines) {
    if (countWords(line.text) === 0) continue;
    const duration = Math.max(0.4, estimateDuration([line], 0));
    segments.push({
      lineId: line.id,
      characterId: line.characterId,
      start: time,
      end: time + duration,
      words: wordTimings(line.text, duration),
    });
    time += duration + lineGap;
  }
  return segments;
}

/** Index of the word being spoken `offset` seconds into its line. */
export function wordIndexAt(words: readonly CaptionWord[], offset: number): number {
  const index = words.findIndex((word) => offset < word.end);
  return index === -1 ? words.length - 1 : index;
}

const SENTENCE_END = /[.!?…。！？؟۔]["'”’»)\]」』]*$/u;

export interface CaptionGroup {
  words: CaptionWord[];
  /** Index in `words` of the word being spoken. */
  active: number;
  /** Position of this caption within the line. */
  index: number;
}

/** The caption on screen while word `active` is spoken. A caption never runs past a sentence. */
export function captionGroup(
  words: readonly CaptionWord[],
  active: number,
  size: number,
): CaptionGroup {
  let start = 0;
  let index = 0;
  for (let i = 1; i <= active; i++) {
    if (i - start >= size || SENTENCE_END.test(words[i - 1]?.word ?? '')) {
      start = i;
      index += 1;
    }
  }
  let end = start + 1;
  while (
    end < words.length &&
    end - start < size &&
    !SENTENCE_END.test(words[end - 1]?.word ?? '')
  ) {
    end += 1;
  }
  return { words: words.slice(start, end), active: active - start, index };
}
