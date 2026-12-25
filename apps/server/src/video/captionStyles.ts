import type { CaptionStyle } from '@brainrot-lab/shared';
import {
  type AssEvent,
  animate,
  assColor,
  contrastColor,
  escapeAss,
  roundedBox,
  scaleTo,
  tag,
} from './ass';
import type { CaptionLayout, PlacedWord, TextSpec } from './captionLayout';
import type { Span } from './timeline';

/** Seconds a word takes to change colour or size. */
const SNAP = 0.07;
const WHITE = assColor('#FFFFFF');
const BLACK = assColor('#0B0B0F');

/** One caption on screen, ready to draw. Word times are seconds from the start of the caption. */
export interface CaptionScene {
  index: number;
  layout: CaptionLayout;
  words: PlacedWord[];
  centerX: number;
  duration: number;
  accent: string;
}

export type Drawing = Pick<AssEvent, 'layer' | 'tags' | 'text'>;

export interface StyleDefinition {
  spec: TextSpec;
  /** Fixes the caption length, whatever the user's words-per-caption setting is. */
  wordsPerGroup?: number;
  /** Keeps the text as written, even when capitals are on. */
  keepCase?: boolean;
  /** Tags for text that libass has to lay out itself, in scripts our fonts lack. */
  plain: (em: number) => string;
  draw: (scene: CaptionScene) => Drawing[];
}

const outline = (color: string, size: number) => `\\3c${color}${tag('bord', size)}`;

function word(
  { layout }: CaptionScene,
  { x, y, word: text }: PlacedWord,
  layer: number,
  tags: string,
  offset = 0,
): Drawing {
  const position = tag('pos', x + offset, y + offset);
  const font = `\\fn${layout.font}${tag('fs', layout.fontSize)}`;
  return { layer, tags: position + font + tags, text: escapeAss(text) };
}

/** Seconds a word is the active one: until the next word starts, so there is no dark moment. */
export function activeSpan(
  { words, duration }: { words: { start: number }[]; duration: number },
  index: number,
): Span {
  const start = index === 0 ? 0 : (words[index]?.start ?? 0);
  return { start, end: words[index + 1]?.start ?? duration + 1 };
}

/** Applies tags while a word is active, then goes back. The first word starts out active. */
function whileActive({ start, end }: Span, active: string, rest: string): string {
  const on = start === 0 ? active : rest + animate(start, start + SNAP, active);
  return on + animate(end, end + SNAP, rest);
}

const highlight: StyleDefinition = {
  spec: { fonts: ['Montserrat Black'], em: 100, wordGap: 0.4, rowHeight: 1.12 },
  plain: (em) => outline(BLACK, em * 0.09) + tag('shad', em * 0.04),
  draw: (scene) => {
    const { em } = scene.layout;
    const accent = assColor(scene.accent);
    const base = `${outline(BLACK, em * 0.09)}${tag('shad', em * 0.045)}\\4a&H60&`;
    return scene.words.map((item, index) => {
      const colors = whileActive(
        activeSpan(scene, index),
        `\\1c${accent}${scaleTo(105)}`,
        `\\1c${WHITE}${scaleTo(100)}`,
      );
      return word(scene, item, 1, base + colors);
    });
  },
};

const karaoke: StyleDefinition = {
  spec: { fonts: ['Montserrat ExtraBold'], em: 82, wordGap: 0.28, rowHeight: 1.3 },
  plain: (em) => outline(BLACK, em * 0.07),
  draw: (scene) => {
    const { em, width, height } = scene.layout;
    const panel: Drawing = {
      layer: 0,
      tags: `${tag('pos', scene.centerX, scene.layout.centerY)}\\1c${BLACK}\\1a&H48&\\bord0\\p1`,
      text: roundedBox(width + em * 0.9, height + em * 0.36, em * 0.38),
    };
    const sung = `\\1c${assColor(scene.accent)}`;
    return scene.words.reduce<Drawing[]>(
      (drawings, item) => {
        const [left, right] = [item.x - item.width / 2 - 3, item.x + item.width / 2 + 3];
        const [top, bottom] = [item.capY - em * 0.7, item.capY + em * 0.7];
        const clip = (edge: number) => `\\clip(${[left, top, edge, bottom].map(Math.round)})`;
        const sweep = clip(left) + animate(item.start, item.end, clip(right));
        drawings.push(word(scene, item, 1, `\\1c${WHITE}\\1a&H50&`));
        drawings.push(word(scene, item, 2, sung + sweep));
        return drawings;
      },
      [panel],
    );
  },
};

const pop: StyleDefinition = {
  spec: { fonts: ['Anton', 'Montserrat Black'], em: 240, wordGap: 0.25, rowHeight: 1.1 },
  wordsPerGroup: 1,
  plain: (em) => outline(BLACK, em * 0.055),
  draw: (scene) => {
    const { em } = scene.layout;
    const bounce = scaleTo(62) + animate(0, 0.08, scaleTo(110)) + animate(0.08, 0.15, scaleTo(100));
    const border = outline(BLACK, em * 0.05);
    const accent = assColor(scene.accent);
    const depth = em * 0.075;
    return scene.words.flatMap((item) => [
      word(scene, item, 0, `\\1c${accent}${outline(accent, em * 0.03)}${bounce}`, depth),
      word(scene, item, 1, `\\1c${WHITE}${border}${bounce}`),
    ]);
  },
};

const boxed: StyleDefinition = {
  spec: { fonts: ['Montserrat ExtraBold'], em: 82, wordGap: 0.46, rowHeight: 1.42 },
  plain: (em) => outline(BLACK, em * 0.08),
  draw: (scene) => {
    const { em } = scene.layout;
    const onBox = `\\1c${assColor(contrastColor(scene.accent))}\\3a&HFF&\\4a&HFF&`;
    const offBox = `\\1c${WHITE}\\3a&H00&\\4a&H60&`;
    const base = outline(BLACK, em * 0.07) + tag('shad', em * 0.03);
    return scene.words.flatMap((item, index) => {
      const span = activeSpan(scene, index);
      const visible =
        span.start === 0 ? '\\1a&H00&' : `\\1a&HFF&${instantly(span.start, '\\1a&H00&')}`;
      const grow = scaleTo(86) + animate(span.start, span.start + SNAP, scaleTo(100));
      const box: Drawing = {
        layer: 0,
        tags:
          `${tag('pos', item.x, item.capY)}\\1c${assColor(scene.accent)}\\bord0` +
          `${visible}${grow}${instantly(span.end, '\\1a&HFF&')}\\p1`,
        text: roundedBox(item.width + em * 0.42, em * 1.22, em * 0.24),
      };
      const text = span.start === 0 ? onBox : offBox + instantly(span.start, onBox);
      return [box, word(scene, item, 1, base + text + instantly(span.end, offBox))];
    });
  },
};

const instantly = (at: number, tags: string) => animate(at, at + 0.001, tags);

const comic: StyleDefinition = {
  spec: { fonts: ['Bangers', 'Montserrat Black'], em: 128, wordGap: 0.32, rowHeight: 1.04 },
  plain: (em) => outline(BLACK, em * 0.06),
  draw: (scene) => {
    const { em } = scene.layout;
    const tilt =
      tag('org', scene.centerX, scene.layout.centerY) + tag('frz', scene.index % 2 ? -3.5 : 4);
    const sticker =
      `${tilt}\\1c${WHITE}${outline(WHITE, em * 0.13)}\\4c${BLACK}` +
      `${tag('xshad', em * 0.05)}${tag('yshad', em * 0.07)}`;
    const letters = `${tilt}\\1c${assColor(scene.accent)}${outline(BLACK, em * 0.055)}`;
    return scene.words.flatMap((item, index) => {
      const punch = whileActive(activeSpan(scene, index), scaleTo(112), scaleTo(96));
      return [word(scene, item, 0, sticker + punch), word(scene, item, 1, letters + punch)];
    });
  },
};

const minimal: StyleDefinition = {
  spec: { fonts: ['Montserrat SemiBold'], em: 66, wordGap: 0.26, rowHeight: 1.28 },
  keepCase: true,
  plain: (em) => outline(BLACK, em * 0.03) + tag('blur', 2),
  draw: (scene) => {
    const { em } = scene.layout;
    const glow = `\\1c${BLACK}\\1a&H50&${outline(BLACK, em * 0.07)}\\3a&H70&${tag('blur', em * 0.12)}`;
    return scene.words.flatMap((item) => [
      word(scene, item, 0, glow, 2),
      word(scene, item, 1, `\\1c${WHITE}`),
    ]);
  },
};

export const CAPTION_STYLES: Record<Exclude<CaptionStyle, 'none'>, StyleDefinition> = {
  highlight,
  karaoke,
  pop,
  boxed,
  comic,
  minimal,
};

/** Colours the active word inside a row that libass lays out. */
export function plainWord(text: string, span: Span, accent: string, hasEffect: boolean): string {
  if (!hasEffect) return escapeAss(text);
  const colors = whileActive(span, `\\1c${assColor(accent)}`, `\\1c${WHITE}`);
  return `{${colors}}${escapeAss(text)}`;
}
