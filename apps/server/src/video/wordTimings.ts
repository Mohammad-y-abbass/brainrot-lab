import { segmentWords, type WordTiming } from '@brainrot-lab/shared';

const LONG_PAUSE = /[.!?…。！？]["'”’»)\]」』]*$/;
const SHORT_PAUSE = /[,;:—–、，；：]["'”’»)\]」』]*$/;
const LONG_PAUSE_WEIGHT = 4;
const SHORT_PAUSE_WEIGHT = 2;

/** Spreads the words over the clip by how long each takes to say. Pauses between them stay silent. */
export function estimateWordTimings(text: string, duration: number): WordTiming[] {
  const seconds = duration > 0 && Number.isFinite(duration) ? duration : 0;
  const words = segmentWords(text);
  const pauses = words.map((word, index) => (index < words.length - 1 ? pauseWeight(word) : 0));
  const weights = words.map(spokenWeight);
  const total = sum(weights) + sum(pauses);
  let position = 0;
  const at = (weight: number) => Math.min(seconds, (seconds * weight) / total);
  return words.map((word, index) => {
    const start = at(position);
    position += weights[index] ?? 0;
    const end = at(position);
    position += pauses[index] ?? 0;
    return { word, start, end };
  });
}

/** Rough speaking time of a word in letters, without the pause after it. */
function spokenWeight(word: string): number {
  let weight = 1;
  for (const character of word) {
    if (/\p{N}/u.test(character)) weight += 3;
    else if (/\p{Script=Han}/u.test(character)) weight += 2.5;
    else if (/[\p{L}\p{N}]/u.test(character)) weight += 1;
  }
  return weight;
}

function pauseWeight(word: string): number {
  if (LONG_PAUSE.test(word)) return LONG_PAUSE_WEIGHT;
  return SHORT_PAUSE.test(word) ? SHORT_PAUSE_WEIGHT : 0;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
