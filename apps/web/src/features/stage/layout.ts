import { type CaptionSettings, FORMATS, type Format, type Position } from '@brainrot-lab/shared';

/**
 * Where things stand in the frame, as shares of its size. These are the numbers the renderer uses
 * (apps/server/src/video/layout.ts), so the preview matches the finished video.
 */
interface FormatLayout {
  characterHeight: number;
  anchors: Record<Position, number>;
  captions: Record<CaptionSettings['position'], number>;
  captionWidth: number;
  captionScale: number;
}

export const LAYOUTS: Record<Format, FormatLayout> = {
  vertical: {
    characterHeight: 0.41,
    anchors: { left: 0.3, center: 0.5, right: 0.7 },
    captions: { top: 0.17, middle: 0.5, bottom: 0.83 },
    captionWidth: 0.86,
    captionScale: 1,
  },
  square: {
    characterHeight: 0.56,
    anchors: { left: 0.27, center: 0.5, right: 0.73 },
    captions: { top: 0.14, middle: 0.5, bottom: 0.85 },
    captionWidth: 0.86,
    captionScale: 0.86,
  },
  wide: {
    characterHeight: 0.6,
    anchors: { left: 0.19, center: 0.5, right: 0.81 },
    captions: { top: 0.14, middle: 0.5, bottom: 0.86 },
    captionWidth: 0.62,
    captionScale: 0.92,
  },
};

const SINK = 0.012;
const HEAD_CLEARANCE = 155;
const MAX_HEIGHT = 0.72;
const MAX_WIDTH = 0.82;

export interface Standing {
  /** Horizontal centre. */
  center: number;
  height: number;
  maxWidth: number;
}

export const BELOW_EDGE = SINK;

export function standCharacter(
  format: Format,
  { position, scale }: { position: Position; scale: number },
): Standing {
  const { characterHeight, anchors } = LAYOUTS[format];
  return {
    center: anchors[position],
    height: Math.min(characterHeight * scale, MAX_HEIGHT),
    maxWidth: MAX_WIDTH,
  };
}

/** Vertical centre of the captions. In the middle they move up to stay clear of the faces. */
export function captionCenter(
  format: Format,
  position: CaptionSettings['position'],
  standing: Standing | undefined,
): number {
  const { captions, captionScale } = LAYOUTS[format];
  if (position !== 'middle') return captions[position];
  const highestHead = 1 + SINK - (standing?.height ?? 0);
  const clearance = (HEAD_CLEARANCE * captionScale) / FORMATS[format].height;
  return Math.max(captions.top, Math.min(captions.middle, highestHead - clearance));
}
