import { groupWords, joinWords } from './captionText';
import type { TimedLine, TimedWord } from './timeline';

const MAX_ROW = 42;
const MAX_CUE = MAX_ROW * 2;
const MAX_SECONDS = 6;

interface Cue {
  start: number;
  end: number;
  text: string;
}

function buildCues(lines: TimedLine[]): Cue[] {
  const isFull = (words: TimedWord[], next: TimedWord) =>
    joinWords([...words, next]).length > MAX_CUE || next.end - (words[0]?.start ?? 0) > MAX_SECONDS;
  return groupWords(lines, isFull).map(({ words, start, end }) => ({
    start,
    end,
    text: wrap(joinWords(words)),
  }));
}

/** Breaks a long cue into two rows of similar length. */
function wrap(text: string): string {
  if (text.length <= MAX_ROW) return text;
  const middle = text.length / 2;
  const spaces = [...text.matchAll(/ /g)].map(({ index }) => index);
  if (spaces.length === 0) return text;
  const best = spaces.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a));
  return `${text.slice(0, best)}\n${text.slice(best + 1)}`;
}

function timestamp(seconds: number, decimal: ',' | '.'): string {
  const total = Math.round(seconds * 1000);
  const pad = (value: number, length = 2) => String(Math.floor(value)).padStart(length, '0');
  const clock = [total / 3_600_000, (total / 60_000) % 60, (total / 1000) % 60];
  return `${clock.map((part) => pad(part)).join(':')}${decimal}${pad(total % 1000, 3)}`;
}

export function toSrt(lines: TimedLine[]): string {
  return buildCues(lines)
    .map(({ start, end, text }, index) => {
      const times = `${timestamp(start, ',')} --> ${timestamp(end, ',')}`;
      return `${index + 1}\n${times}\n${text}\n`;
    })
    .join('\n');
}

export function toVtt(lines: TimedLine[]): string {
  const escapeVtt = (text: string) =>
    text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const cues = buildCues(lines).map(({ start, end, text }) => {
    return `${timestamp(start, '.')} --> ${timestamp(end, '.')}\n${escapeVtt(text)}\n`;
  });
  return ['WEBVTT\n', ...cues].join('\n');
}
