import { type CaptionSettings, FORMATS, type Format, type Position } from '@brainrot-lab/shared';

interface FormatLayout {
  /** Height of a character at scale 1, as a share of the frame. */
  characterHeight: number;
  /** Horizontal centre of the character, as a share of the frame. */
  anchors: Record<Position, number>;
  /** Vertical centre of the captions, as a share of the frame. */
  captions: Record<CaptionSettings['position'], number>;
  /** Widest caption line, as a share of the frame. */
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

/** Characters stand slightly below the frame edge, so a bounce never shows a gap under them. */
export const SINK = 0.012;
/** Pixels between the middle of the captions and the heads below: room for two rows. */
const HEAD_CLEARANCE = 155;
const MAX_HEIGHT = 0.72;
const MAX_WIDTH = 0.82;
const EDGE_MARGIN = 0.02;

/** Pixels in the full-quality frame. */
export interface Placement {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Stands a character on the bottom edge. Only the one who is talking is ever on screen. */
export function placeCharacter(
  format: Format,
  { position, scale, aspect }: { position: Position; scale: number; aspect: number },
): Placement {
  const { width: frameWidth, height: frameHeight } = FORMATS[format];
  const { characterHeight, anchors } = LAYOUTS[format];
  const height = Math.min(
    frameHeight * Math.min(characterHeight * scale, MAX_HEIGHT),
    (frameWidth * MAX_WIDTH) / aspect,
  );
  const width = height * aspect;
  const margin = frameWidth * EDGE_MARGIN;
  const wanted = frameWidth * anchors[position] - width / 2;
  const left = Math.min(Math.max(wanted, margin), frameWidth - margin - width);
  return { left, top: frameHeight * (1 + SINK) - height, width, height };
}

/** Vertical centre of the captions. The middle position moves up to stay clear of the faces. */
export function captionCenter(
  format: Format,
  position: CaptionSettings['position'],
  placements: Iterable<Placement>,
): number {
  const { height } = FORMATS[format];
  const { captions, captionScale } = LAYOUTS[format];
  const wanted = captions[position] * height;
  if (position !== 'middle') return wanted;
  const highestHead = Math.min(height, ...[...placements].map(({ top }) => top));
  return Math.max(
    captions.top * height,
    Math.min(wanted, highestHead - HEAD_CLEARANCE * captionScale),
  );
}
