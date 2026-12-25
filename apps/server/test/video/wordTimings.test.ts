import type { WordTiming } from '@brainrot-lab/shared';
import { describe, expect, it } from 'vitest';
import { estimateWordTimings } from '../../src/video/wordTimings';

function expectValid(words: WordTiming[], duration: number) {
  let cursor = 0;
  for (const { start, end } of words) {
    expect(start).toBeGreaterThanOrEqual(cursor);
    expect(end).toBeGreaterThanOrEqual(start);
    cursor = end;
  }
  expect(cursor).toBeLessThanOrEqual(duration);
}

const texts = (words: WordTiming[]) => words.map(({ word }) => word);

describe('estimateWordTimings', () => {
  it('fills the clip, giving long words and punctuation more time', () => {
    const words = estimateWordTimings('I understand. No, wait', 4);
    expect(texts(words)).toEqual(['I', 'understand.', 'No,', 'wait']);
    expectValid(words, 4);
    const [first, second, third, last] = words as [WordTiming, WordTiming, WordTiming, WordTiming];
    expect(second.end - second.start).toBeGreaterThan(first.end - first.start);
    expect(third.start - second.end).toBeGreaterThan(last.start - third.end);
    expect(first.start).toBe(0);
    expect(last.end).toBeCloseTo(4);
  });

  it.each([
    '「こんにちは、世界！」今日は良い天気ですね。',
    '你好，世界！今天天气很好。',
    'สวัสดีชาวโลก',
  ])('segments %s and loses nothing', (text) => {
    const words = estimateWordTimings(text, 3);
    expect(words.length).toBeGreaterThan(2);
    expect(texts(words).join('')).toBe(text);
    expect(texts(words).every((word) => /[\p{L}\p{N}]/u.test(word))).toBe(true);
    expectValid(words, 3);
  });

  it('handles empty text, bare punctuation and unusable durations', () => {
    expect(estimateWordTimings('  \n ', 3)).toEqual([]);
    expect(estimateWordTimings('...', 3)).toEqual([{ word: '...', start: 0, end: 3 }]);
    for (const duration of [0, -1, Number.NaN]) {
      expect(estimateWordTimings('a b', duration)).toHaveLength(2);
      expectValid(estimateWordTimings('a b', duration), 0);
    }
  });
});
