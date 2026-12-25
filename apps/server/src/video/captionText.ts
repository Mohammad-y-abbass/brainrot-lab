import type { TimedLine, TimedWord } from './timeline';

const SENTENCE_END = /[.!?…。！？؟۔]["'”’»)\]」』]*$/u;
/** A pause this long starts a new caption. */
const PAUSE = 0.7;
/** A caption stays up this long after its last word, unless the next one comes sooner. */
const HOLD = 0.4;

const endsSentence = (word: string) => SENTENCE_END.test(word);

export function joinWords(words: TimedWord[]): string {
  return words.map(({ word, glued }, index) => (index > 0 && !glued ? ` ${word}` : word)).join('');
}

export interface CaptionGroup {
  words: TimedWord[];
  start: number;
  end: number;
}

/**
 * Splits lines into captions for which `isFull` decides when no further word fits. A caption never
 * crosses a line, a sentence end or a long pause, and never overlaps the next one.
 */
export function groupWords(
  lines: Pick<TimedLine, 'words'>[],
  isFull: (words: TimedWord[], next: TimedWord) => boolean,
): CaptionGroup[] {
  const groups: TimedWord[][] = [];
  for (const { words } of lines) {
    let current: TimedWord[] = [];
    for (const word of words) {
      const last = current.at(-1);
      const breaks =
        !last || endsSentence(last.word) || word.start - last.end > PAUSE || isFull(current, word);
      if (breaks) {
        current = [];
        groups.push(current);
      }
      current.push(word);
    }
  }
  return groups
    .map((words, index) => {
      const start = words[0]?.start ?? 0;
      const nextStart = groups[index + 1]?.[0]?.start ?? Number.POSITIVE_INFINITY;
      return { words, start, end: Math.min((words.at(-1)?.end ?? start) + HOLD, nextStart) };
    })
    .filter(({ start, end }) => end - start >= 0.01);
}
