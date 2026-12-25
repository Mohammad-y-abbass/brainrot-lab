import { FORMATS } from '@brainrot-lab/shared';
import { expect, test } from 'vitest';
import { insideExpression, stepExpression } from '../../src/video/expression';
import { placeCharacter } from '../../src/video/layout';
import { mouthOpenings, speakingTurns } from '../../src/video/motion';
import { buildTimeline } from '../../src/video/timeline';
import { sceneLine, settings } from './fixtures';

const lines = [
  sceneLine('one two', { characterId: 'a' }),
  sceneLine('three four', { characterId: 'b' }),
  sceneLine('five six', { characterId: 'b', emphasis: true }),
];

test('places lines one after the other with the gap between them', () => {
  const timeline = buildTimeline({ lines, settings: settings() });
  expect(timeline.lines.map(({ start, end }) => [start, end])).toEqual([
    [0, 1],
    [1.5, 2.5],
    [3, 4],
  ]);
  expect(timeline.duration).toBeCloseTo(4.7);
  expect(timeline.lines[1]?.words[1]).toMatchObject({ word: 'four', start: 2, end: 2.5 });
});

test('zooms on the opening and punchlines, and shakes on punchlines', () => {
  const timeline = buildTimeline({ lines, settings: settings() });
  expect(timeline.zooms.map(({ start }) => start)).toEqual([0, 3]);
  expect(timeline.shakes.map(({ start }) => start)).toEqual([3]);
});

test('leaves out effects that are switched off', () => {
  const effects = { punchZoom: false, shake: false };
  const timeline = buildTimeline({ lines, settings: settings({ effects }) });
  expect(timeline).toMatchObject({ zooms: [], shakes: [] });
});

test('merges consecutive lines of one speaker into one turn', () => {
  const timeline = buildTimeline({ lines, settings: settings() });
  expect(speakingTurns(timeline, 'a')).toEqual([{ start: 0, end: 1.5 }]);
  expect(speakingTurns(timeline, 'b')).toEqual([{ start: 1.5, end: timeline.duration }]);
});

test('opens the mouth more often in longer words', () => {
  expect(mouthOpenings([{ word: 'a', start: 0, end: 0.1 }])).toHaveLength(1);
  expect(mouthOpenings([{ word: 'unbelievable', start: 0, end: 1 }])).toHaveLength(5);
});

/** Runs an FFmpeg expression that only uses if, lt and t. */
function evaluate(expression: string, t: number): number {
  const code = expression.replaceAll('if(', 'choose(');
  const choose = (condition: boolean, yes: number, no: number) => (condition ? yes : no);
  const lt = (a: number, b: number) => a < b;
  return new Function('choose', 'lt', 't', `return ${code}`)(choose, lt, t) as number;
}

test('step expressions stay shallow and give the value of the latest step', () => {
  const steps = Array.from({ length: 1000 }, (_, index) => ({ at: index, value: index * 2 }));
  const expression = stepExpression(steps, -1);
  for (const [t, value] of [
    [-0.5, -1],
    [0, 0],
    [1.5, 2],
    [999, 1998],
    [5000, 1998],
  ] as const) {
    expect(evaluate(expression, t)).toBe(value);
  }
  let [depth, deepest] = [0, 0];
  for (const character of expression) {
    if (character === '(') deepest = Math.max(deepest, ++depth);
    if (character === ')') depth--;
  }
  expect(deepest).toBeLessThan(15);
});

test('inside expressions are on only during the spans', () => {
  const expression = insideExpression([
    { start: 1, end: 2 },
    { start: 2, end: 3 },
    { start: 5, end: 6 },
  ]);
  const at = [0, 1, 2, 2.9, 3, 5.5, 6].map((t) => evaluate(expression, t));
  expect(at).toEqual([0, 1, 1, 1, 0, 1, 0]);
});

test('keeps a wide or oversized character inside the frame', () => {
  for (const format of ['vertical', 'square', 'wide'] as const) {
    for (const position of ['left', 'center', 'right'] as const) {
      const { left, width } = placeCharacter(format, { position, scale: 1.6, aspect: 2 });
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + width).toBeLessThanOrEqual(FORMATS[format].width);
    }
  }
});
