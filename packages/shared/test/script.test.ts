import { describe, expect, it } from 'vitest';
import { appSettingsSchema, estimateDuration, parseScript } from '../src/index';

describe('parseScript', () => {
  it('reads the common label styles', () => {
    expect(parseScript('Nova: Hi there\n**Rex** (angrily): No!\n[Pip] Hello')).toEqual([
      { speaker: 'Nova', text: 'Hi there' },
      { speaker: 'Rex', text: 'No!' },
      { speaker: 'Pip', text: 'Hello' },
    ]);
  });

  it('does not mistake times or links for speakers', () => {
    expect(parseScript('10:30 is late\nhttps://example.com').map((l) => l.speaker)).toEqual([
      null,
      null,
    ]);
  });

  it('skips blank lines and list markers', () => {
    expect(parseScript('\n- Just text\n\n')).toEqual([{ speaker: null, text: 'Just text' }]);
  });
});

describe('estimateDuration', () => {
  it('counts words in languages written without spaces', () => {
    expect(
      estimateDuration([{ text: '今日はとてもいい天気ですね。散歩に行きましょう。' }]),
    ).toBeGreaterThan(3);
  });

  it('ignores empty lines and adds gaps only between spoken ones', () => {
    const line = {
      text: 'one two three four five six seven eight nine ten eleven twelve thirteen',
    };
    expect(estimateDuration([line, { text: ' ' }, line], 1)).toBeCloseTo(11);
  });
});

it('settings are complete when built from nothing', () => {
  const settings = appSettingsSchema.parse({});
  expect(settings.video.captions.style).toBe('highlight');
  expect(settings.video.effects.punchZoom).toBe(true);
});
