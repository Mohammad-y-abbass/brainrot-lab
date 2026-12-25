import type { CaptionSettings, CaptionStyle } from '@brainrot-lab/shared';
import type { CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import { textOn } from '@/lib/color';
import { textDirection } from '@/lib/text-direction';
import { type CaptionWord, captionGroup } from './timing';
import './caption.css';

/** Font size at scale 1, in pixels of a 1080px-wide video. Same values as the renderer. */
const FONT_PIXELS: Record<Exclude<CaptionStyle, 'none'>, number> = {
  highlight: 100,
  karaoke: 82,
  pop: 240,
  boxed: 82,
  comic: 128,
  minimal: 66,
};
/** Average width of a capital letter in each font, for a font size of 1. */
const LETTER_WIDTH: Record<Exclude<CaptionStyle, 'none'>, number> = {
  highlight: 0.78,
  karaoke: 0.76,
  pop: 0.46,
  boxed: 0.76,
  comic: 0.5,
  minimal: 0.62,
};

/** Chinese, Japanese and Korean characters fill a square, in whatever font the system has. */
const SQUARE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** Rough width of a word for a font size of 1. */
function emWidth(word: string, letter: number): number {
  return Array.from(word).reduce((sum, char) => sum + (SQUARE.test(char) ? 1.05 : letter), 0);
}

interface CaptionProps {
  words: readonly CaptionWord[];
  /** Index of the word being spoken. */
  active: number;
  settings: CaptionSettings;
  /** Widest line, as a share of the frame around it. */
  maxWidth?: number;
  /** Runs per-word animations. Off for still samples. */
  animate?: boolean;
}

/** One caption, sized in container units so it scales with whatever frame it sits in. */
export function Caption({
  words,
  active,
  settings,
  maxWidth = 0.86,
  animate = true,
}: CaptionProps) {
  const { style, scale, uppercase, accent, wordsPerGroup } = settings;
  if (style === 'none' || words.length === 0) return null;
  const group = captionGroup(words, active, style === 'pop' ? 1 : wordsPerGroup);
  const longest = Math.max(...group.words.map(({ word }) => emWidth(word, LETTER_WIDTH[style])));
  const width = maxWidth * 100;
  const variables = {
    '--caption-accent': accent,
    '--caption-on-accent': textOn(accent),
    // Shrinks until the longest word fits, as the renderer does.
    fontSize: `min(${(FONT_PIXELS[style] / 10.8) * scale}cqmin, ${width / longest}cqw)`,
    maxWidth: `${width}cqw`,
  } as CSSProperties;
  return (
    <p
      className={cn(
        'caption',
        `caption-${style}`,
        uppercase && style !== 'minimal' && 'uppercase',
        style === 'comic' && group.index % 2 === 1 && 'caption-tilt-back',
      )}
      // From the whole line, so a caption that is one foreign word still reads the right way.
      dir={textDirection(words.map(({ word }) => word).join(' '))}
      data-unspaced={group.words.some((word, index) => index > 0 && word.glued) || undefined}
      data-animate={animate || undefined}
      style={variables}
    >
      {group.words.map((word, index) => {
        const state = index === group.active ? 'active' : index < group.active ? 'said' : 'next';
        return (
          <span
            // A new key when the word becomes active restarts its animation.
            key={`${word.start}-${state === 'active'}`}
            className="caption-word"
            data-state={state}
            data-word={word.word}
            data-glued={(index > 0 && word.glued) || undefined}
            style={{ animationDuration: `${Math.max(0.12, word.end - word.start)}s` }}
          >
            {word.word}
          </span>
        );
      })}
    </p>
  );
}
