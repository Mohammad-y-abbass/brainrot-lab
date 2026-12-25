import { type CaptionSettings, FORMATS, type Format } from '@brainrot-lab/shared';
import { type AssEvent, assDocument, tag } from './ass';
import { layoutCaption } from './captionLayout';
import {
  activeSpan,
  CAPTION_STYLES,
  type Drawing,
  plainWord,
  type StyleDefinition,
} from './captionStyles';
import { type CaptionGroup, groupWords } from './captionText';
import { LAYOUTS } from './layout';
import type { TimedLine, TimedWord } from './timeline';

/** Our caption fonts have no emoji, and libass cannot draw colour ones. */
const EMOJI =
  /(?![©®™‼⁉])\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f/gu;

/** Share of the frame height kept free above and below captions. */
const EDGE = 0.04;

export interface CaptionInput {
  lines: Pick<TimedLine, 'words'>[];
  settings: CaptionSettings;
  format: Format;
  /** Vertical centre of the captions in full-quality pixels. */
  centerY: number;
}

/** The burned-in captions as an ASS file, or null when captions are off. */
export function buildAss({ lines, settings, format, centerY }: CaptionInput): string | null {
  if (settings.style === 'none') return null;
  const style = CAPTION_STYLES[settings.style];
  const limit = style.wordsPerGroup ?? settings.wordsPerGroup;
  const groups = groupWords(
    lines.map(({ words }) => ({ words: displayWords(words, settings, style) })),
    (words) => words.length >= limit,
  );
  const events = groups.flatMap((group, index) =>
    drawGroup(group, index, { style, settings, format, centerY }).map(
      (drawing): AssEvent => ({ ...drawing, start: group.start, end: group.end }),
    ),
  );
  return assDocument(FORMATS[format], style.spec.fonts[0], events);
}

function displayWords(
  words: TimedWord[],
  { uppercase }: CaptionSettings,
  { keepCase }: StyleDefinition,
): TimedWord[] {
  return words
    .map((timing) => {
      const word = timing.word.replace(EMOJI, '').trim();
      return { ...timing, word: uppercase && !keepCase ? word.toUpperCase() : word };
    })
    .filter(({ word }) => word !== '');
}

interface GroupContext extends Omit<CaptionInput, 'lines'> {
  style: StyleDefinition;
}

function drawGroup(
  { words: absoluteWords, start, end }: CaptionGroup,
  index: number,
  { style, settings, format, centerY }: GroupContext,
): Drawing[] {
  const { width: frameWidth, height: frameHeight } = FORMATS[format];
  const { captionWidth, captionScale } = LAYOUTS[format];
  const words = absoluteWords.map((word) => ({
    ...word,
    start: word.start - start,
    end: word.end - start,
  }));
  const box = {
    centerX: frameWidth / 2,
    centerY,
    maxWidth: frameWidth * captionWidth,
    top: frameHeight * EDGE,
    bottom: frameHeight * (1 - EDGE),
  };
  const spec = { ...style.spec, em: style.spec.em * settings.scale * captionScale };
  const layout = layoutCaption(words, spec, box);
  const timing = { words, duration: end - start };
  const { centerX } = box;
  if (layout.placed) {
    const scene = { index, layout, centerX, accent: settings.accent };
    return style.draw({ ...scene, words: layout.placed, duration: timing.duration });
  }

  let position = 0;
  const rows = layout.rows.map((row) =>
    row.reduce((text, { word, glued }, column) => {
      const span = activeSpan(timing, position++);
      const gap = column > 0 && !glued ? ' ' : '';
      return text + gap + plainWord(word, span, settings.accent, !style.keepCase);
    }, ''),
  );
  // \fe-1 lets libass detect right-to-left text, \b1 makes it look for a bold system font.
  const tags = `${tag('pos', centerX, layout.centerY)}${tag('fs', layout.fontSize)}\\fe-1\\b1`;
  return [{ layer: 1, tags: tags + style.plain(layout.em), text: rows.join('\\N') }];
}
