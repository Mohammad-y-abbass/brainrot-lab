import type { EffectSettings } from '@brainrot-lab/shared';
import { insideExpression, round } from './expression';
import type { FigureFiles } from './figures';
import { type Placement, SINK } from './layout';
import { cameraFilter, figureMotion, mouthOpenings, speakingTurns } from './motion';
import type { Timeline } from './timeline';

export const FPS = 30;
export const ASS_FILE = 'captions.ass';
export const FONTS_DIR = 'fonts';
/** Swscale would otherwise use the standard-definition colour matrix. */
const TO_BT709 = 'out_color_matrix=bt709:out_range=tv';

export interface PlacedFigure {
  id: string;
  files: FigureFiles;
  /** In output pixels. */
  placement: Placement;
}

export interface GraphInput {
  size: { width: number; height: number };
  timeline: Timeline;
  figures: PlacedFigure[];
  effects: EffectSettings;
  hasCaptions: boolean;
  accent: string;
  encoderFilter: string;
}

export interface VideoGraph {
  /** Image inputs, in order, starting at input 1. Input 0 is the background. */
  images: string[];
  filter: string;
}

interface Layer {
  image: string;
  x: string;
  y: string;
  enable: string;
}

/** The whole picture as one FFmpeg filter graph that ends in the label [video]. */
export function buildGraph(input: GraphInput): VideoGraph {
  const { size, timeline, figures, effects, hasCaptions, accent, encoderFilter } = input;
  const { width, height } = size;
  const layers = figures.flatMap((figure) => figureLayers(figure, input));
  const parts = [
    `[0:v]fps=${FPS}:start_time=0,scale=${width}:${height}:force_original_aspect_ratio=increase:` +
      `flags=bicubic:${TO_BT709},crop=${width}:${height},setsar=1,format=yuv420p[scene0]`,
  ];
  layers.forEach(({ x, y, enable }, index) => {
    parts.push(
      `[${index + 1}:v]scale=${TO_BT709},format=yuva420p[image${index}]`,
      `[scene${index}][image${index}]overlay=x='${x}':y='${y}':enable='${enable}'[scene${index + 1}]`,
    );
  });

  const finish = [cameraFilter(timeline, FPS)];
  if (effects.vignette) finish.push('vignette=angle=PI/5');
  if (hasCaptions) finish.push(`ass=${ASS_FILE}:fontsdir=${FONTS_DIR}`);
  const chain = finish.filter((filter) => filter !== null);

  const scene = `[scene${layers.length}]`;
  if (!effects.progressBar) {
    parts.push(`${scene}${[...chain, encoderFilter].join(',')}[video]`);
  } else {
    const bar = 2 * Math.round(height * 0.0035) + 2;
    const track = `drawbox=y=ih-${bar}:w=iw:h=${bar}:color=black@0.45:t=fill`;
    parts.push(
      `${scene}${[...chain, track].join(',')}[tracked]`,
      `color=c=${accent}:s=${width}x${bar}:r=${FPS},scale=${TO_BT709},format=yuv420p[bar]`,
      `[tracked][bar]overlay=x='-w+w*t/${round(timeline.duration)}':y=H-h,${encoderFilter}[video]`,
    );
  }
  return { images: layers.map(({ image }) => image), filter: parts.join(';\n') };
}

/** A character shows only during their own turns, with exactly one image at a time. */
function figureLayers(
  { id, files, placement }: PlacedFigure,
  { timeline, effects, size }: GraphInput,
): Layer[] {
  const turns = speakingTurns(timeline, id);
  const lines = timeline.lines.filter(({ characterId }) => characterId === id);
  const hop = effects.talkingMotion ? size.height * SINK : 0;
  const motion = figureMotion(placement, lines, turns, hop);
  const onStage = insideExpression(turns);
  if (!files.talking || !effects.talkingMotion) {
    return [{ ...motion, image: files.idle, enable: onStage }];
  }
  const talking = insideExpression(mouthOpenings(lines.flatMap(({ words }) => words)));
  return [
    { ...motion, image: files.idle, enable: `${onStage}*not(${talking})` },
    { ...motion, image: files.talking, enable: talking },
  ];
}
