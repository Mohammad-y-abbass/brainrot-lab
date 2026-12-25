import { type CaptionSettings, captionSettingsSchema } from '@brainrot-lab/shared';
import { describe, expect, test } from 'vitest';
import { assColor, contrastColor, escapeAss } from '../../src/video/ass';
import { layoutCaption } from '../../src/video/captionLayout';
import { buildAss } from '../../src/video/captions';
import { groupWords, joinWords } from '../../src/video/captionText';
import { toSrt, toVtt } from '../../src/video/subtitles';
import { buildTimeline } from '../../src/video/timeline';
import type { SceneLine } from '../../src/video/types';
import { sceneLine, settings } from './fixtures';

const timed = (...lines: SceneLine[]) => buildTimeline({ lines, settings: settings() }).lines;
const texts = (lines: SceneLine[], limit = 3) =>
  groupWords(timed(...lines), (words) => words.length >= limit).map(({ words }) =>
    joinWords(words),
  );
const ass = (lines: SceneLine[], captions: Partial<CaptionSettings> = {}) =>
  buildAss({
    lines: timed(...lines),
    settings: captionSettingsSchema.parse(captions),
    format: 'vertical',
    centerY: 900,
  }) ?? '';
const dialogue = (document: string) =>
  document.split('\n').filter((line) => line.startsWith('Dialogue:'));

describe('grouping', () => {
  test('breaks at the word limit, sentence ends and line changes', () => {
    const lines = [sceneLine('one two three four. five'), sceneLine('six', { characterId: 'b' })];
    expect(texts(lines)).toEqual(['one two three', 'four.', 'five', 'six']);
  });

  test('breaks at a long pause', () => {
    const words = [
      { word: 'wait', start: 0, end: 0.5 },
      { word: 'what', start: 2, end: 2.5 },
    ];
    expect(texts([sceneLine('wait what', { duration: 3, words })])).toEqual(['wait', 'what']);
  });

  test('captions never overlap and leave no gap between words that follow each other', () => {
    const lines = timed(sceneLine('a b c d e f g h'), sceneLine('i j k l'));
    const groups = groupWords(lines, (words) => words.length >= 3);
    groups.slice(1).forEach((group, index) => {
      expect(groups[index]?.end).toBeLessThanOrEqual(group.start);
    });
    expect(groups[0]?.end).toBe(groups[1]?.start);
  });

  test('joins unspaced scripts the way the script is written', () => {
    const words = ['蜂蜜', 'は', '甘い', 'です'].map((word, index) => ({
      ...{ word, start: index * 0.5, end: index * 0.5 + 0.5 },
    }));
    const line = sceneLine('蜂蜜は甘い です', { duration: 2, words });
    expect(texts([line], 9)).toEqual(['蜂蜜は甘い です']);
    expect(toSrt(timed(line))).toContain('\n蜂蜜は甘い です\n');
    expect(toVtt(timed(line))).toContain('\n蜂蜜は甘い です\n');
  });
});

describe('ASS', () => {
  test('user text cannot start a tag, an escape or a new row', () => {
    const escaped = escapeAss('{\\b1}a\\N b\nc');
    expect(escaped.replaceAll('\\{', '').replaceAll('\\}', '')).not.toMatch(/[{}\n]/);
    expect(escaped).not.toContain('\\N');
    expect(escaped).not.toContain('\\b1');
  });

  test('converts colours and picks readable text for a box', () => {
    expect(assColor('#FFC629')).toBe('&H29C6FF&');
    expect(contrastColor('#FFC629')).toBe('#111111');
    expect(contrastColor('#2030A0')).toBe('#FFFFFF');
  });

  test('gives every style its own look and honours the accent', () => {
    const styles = ['highlight', 'karaoke', 'pop', 'boxed', 'comic', 'minimal'] as const;
    const documents = styles.map((style) =>
      ass([sceneLine('hello big world')], { style, accent: '#12AB34' }),
    );
    expect(new Set(documents).size).toBe(styles.length);
    for (const document of documents.slice(0, -1)) expect(document).toContain('&H34AB12&');
    expect(
      buildAss({
        lines: [],
        settings: captionSettingsSchema.parse({ style: 'none' }),
        format: 'wide',
        centerY: 0,
      }),
    ).toBeNull();
  });

  test('uppercase is optional and never applies to the minimal style', () => {
    const lines = [sceneLine('Hello')];
    expect(ass(lines)).toContain('HELLO');
    expect(ass(lines, { uppercase: false })).toContain('Hello');
    expect(ass(lines, { style: 'minimal' })).toContain('Hello');
  });

  test('drops emoji, which cannot be burned in', () => {
    expect(dialogue(ass([sceneLine('nice 🎉👩‍🚀 one')]))).toHaveLength(2);
  });

  test('lets libass lay out scripts our fonts lack, as one event', () => {
    expect(dialogue(ass([sceneLine('هل تعلم أن')]))).toHaveLength(1);
  });

  test('long words shrink to fit and tall captions stay inside the frame', () => {
    const box = { centerX: 540, centerY: 1900, maxWidth: 900, top: 80, bottom: 1840 };
    const spec = { fonts: ['Anton'], em: 300, wordGap: 0.3, rowHeight: 1.2 } as const;
    const words = timed(sceneLine('supercalifragilisticexpialidocious yes no'))[0]?.words ?? [];
    const layout = layoutCaption(words, spec, box);
    expect(layout.width).toBeLessThanOrEqual(900.01);
    expect(layout.centerY + layout.height / 2).toBeLessThanOrEqual(1840.01);
  });
});

describe('subtitle files', () => {
  const lines = timed(
    sceneLine(
      'This is a sentence. And <b>this</b> one & that is rather long, so it takes two rows.',
    ),
  );

  test('SRT has numbered, sentence-sized cues', () => {
    const [first, second] = toSrt(lines).split('\n\n');
    expect(first).toBe('1\n00:00:00,000 --> 00:00:02,000\nThis is a sentence.');
    expect(second).toMatch(/^2\n00:00:02,000 --> /);
    for (const row of toSrt(lines).split('\n')) expect(row.length).toBeLessThanOrEqual(46);
  });

  test('VTT has a header and escapes markup', () => {
    const vtt = toVtt(lines);
    expect(vtt).toMatch(/^WEBVTT\n\n00:00:00\.000 --> 00:00:02\.000\n/);
    expect(vtt).toContain('&lt;b&gt;this&lt;/b&gt;');
    expect(vtt).toContain('&amp;');
  });
});
