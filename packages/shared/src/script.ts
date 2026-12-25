import type { ScriptLine } from './domain';
import { segmentWords } from './words';

/** Average conversational speaking rate for short-form video. */
const WORDS_PER_SECOND = 2.6;

export function countWords(text: string): number {
  return segmentWords(text).length;
}

/** Rough length in seconds, before any audio exists. */
export function estimateDuration(lines: Pick<ScriptLine, 'text'>[], lineGap = 0.15): number {
  const spoken = lines.filter((line) => line.text.trim());
  const words = spoken.reduce((sum, line) => sum + countWords(line.text), 0);
  return words / WORDS_PER_SECOND + Math.max(0, spoken.length - 1) * lineGap;
}

export function wordsForDuration(seconds: number): number {
  return Math.round(seconds * WORDS_PER_SECOND);
}

export interface PastedLine {
  /** Speaker label as typed, or null when the line had none. */
  speaker: string | null;
  text: string;
}

/**
 * Parses a pasted script. Accepts "Name: text", "Name (angrily): text" and
 * "[Name] text". Lines without a label are kept with a null speaker.
 */
export function parseScript(input: string): PastedLine[] {
  const result: PastedLine[] = [];
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim().replace(/^[-*•]\s+/, '');
    if (!line) continue;
    const match =
      /^\*{0,2}([\p{L}\p{N}][\p{L}\p{N} ._'-]{0,39}?)\*{0,2}\s*(?:\([^)]*\))?\s*:\*{0,2}\s*(\S.*)$/u.exec(
        line,
      ) ?? /^\[([^\]]{1,40})\]:?\s*(\S.*)$/.exec(line);
    // "10:30" and URLs are not speaker labels.
    const isLabel = match && !/^\d+$/.test(match[1] ?? '') && !/^\/\//.test(match[2] ?? '');
    if (isLabel) result.push({ speaker: match[1]?.trim() ?? null, text: match[2]?.trim() ?? '' });
    else result.push({ speaker: null, text: line });
  }
  return result;
}
