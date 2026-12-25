import { describe, expect, it } from 'vitest';
import { captionCenter, standCharacter } from '@/features/stage/layout';
import { createPlayback } from '@/features/stage/playback';
import { buildSegments, captionGroup, wordTimings } from '@/features/stage/timing';
import { textOn } from '@/lib/color';
import { textDirection } from '@/lib/text-direction';
import { makeLine } from './fixtures';

const shown = (text: string, active: number, size: number) =>
  captionGroup(wordTimings(text, 4), active, size).words.map(({ word }) => word);

describe('captions', () => {
  it('groups words and never runs past a sentence', () => {
    const text = 'Stop everything. Is this a sandwich?';
    expect(shown(text, 0, 3)).toEqual(['Stop', 'everything.']);
    expect(shown(text, 3, 3)).toEqual(['Is', 'this', 'a']);
    expect(shown(text, 5, 3)).toEqual(['sandwich?']);
  });

  it('splits languages without spaces, and keeps their words together', () => {
    const words = wordTimings('今日は暑いですね。 Really hot', 4);
    expect(words.length).toBeGreaterThan(3);
    expect(words.map(({ word }) => word).join('')).toBe('今日は暑いですね。Reallyhot');
    expect(words[1]?.glued).toBe(true);
    expect(words.slice(-2).map(({ glued }) => glued)).toEqual([false, false]);
  });

  it('moves up from the middle to stay clear of faces', () => {
    const tall = standCharacter('vertical', { position: 'left', scale: 1.6 });
    expect(captionCenter('vertical', 'middle', tall)).toBeLessThan(0.4);
    expect(captionCenter('vertical', 'bottom', tall)).toBe(0.83);
  });
});

describe('timeline', () => {
  const lines = [makeLine('a', 'x', 'One two three'), makeLine('b', 'y', ' ')];

  it('skips empty lines', () => {
    expect(buildSegments(lines, 0.2).map(({ lineId }) => lineId)).toEqual(['a']);
  });

  it('follows the end of a line while it is being typed', () => {
    const playback = createPlayback();
    playback.setSegments(buildSegments(lines, 0));
    playback.seek(playback.getState().duration - 0.001);
    playback.setSegments(buildSegments([makeLine('a', 'x', 'One two three four five')], 0));
    const { time, duration } = playback.getState();
    expect(duration - time).toBeLessThan(0.01);
  });
});

it('finds the reading direction from the first letter', () => {
  expect(textDirection('12: مرحبا world')).toBe('rtl');
  expect(textDirection('שלום')).toBe('rtl');
  expect(textDirection('Hello مرحبا')).toBe('ltr');
  expect(textDirection('123')).toBe('ltr');
});

it('picks readable text for any accent colour', () => {
  expect(textOn('#FFC629')).toBe('#000000');
  expect(textOn('#7856D6')).toBe('#ffffff');
});
