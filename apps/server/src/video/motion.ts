import type { WordTiming } from '@brainrot-lab/shared';
import { insideExpression, round, stepExpression } from './expression';
import type { Placement } from './layout';
import { SHAKE_SECONDS, type Span, type TimedLine, type Timeline, ZOOM_SECONDS } from './timeline';

const ENTRANCE_SECONDS = 0.24;
const HOPS_PER_SECOND = 2.8;
const ZOOM_AMOUNT = 0.12;
/** Low in the frame, so characters keep their feet while the picture zooms. */
const ZOOM_PIVOT_Y = 0.72;
/** Extra zoom that hides the frame edges while the picture shakes. */
const SHAKE_COVER = 0.045;
const SYLLABLE_SECONDS = 0.2;

/** Spans in which each character has the floor. A turn lasts until the next speaker starts. */
export function speakingTurns({ lines, duration }: Timeline, characterId: string): Span[] {
  const turns: Span[] = [];
  lines.forEach((line, index) => {
    if (line.characterId !== characterId) return;
    const end = lines[index + 1]?.start ?? duration;
    const last = turns.at(-1);
    if (last && lines[index - 1]?.characterId === characterId) last.end = end;
    else turns.push({ start: line.start, end });
  });
  return turns;
}

/** Spans in which the mouth is open: about one opening per syllable of each word. */
export function mouthOpenings(words: WordTiming[]): Span[] {
  return words.flatMap(({ start, end }) => {
    const count = Math.max(1, Math.round((end - start) / SYLLABLE_SECONDS));
    const beat = (end - start) / count;
    return Array.from({ length: count }, (_, index) => ({
      start: start + index * beat,
      end: start + (index + 0.62) * beat,
    }));
  });
}

export interface FigureMotion {
  x: string;
  y: string;
}

/** Position over time: slides in when a turn starts and hops while talking. */
export function figureMotion(
  { left, top, height }: Placement,
  lines: TimedLine[],
  entrances: Span[],
  hop: number,
): FigureMotion {
  const x = String(Math.round(left));
  const base = Math.round(top);
  const parts = [String(base)];
  // The opening frame is what people see first, so whoever starts is already there.
  const slides = entrances.filter(({ start }) => start > 0);
  if (slides.length > 0) {
    const since = `(t-${stepExpression(startSteps(slides), -9)})`;
    parts.push(`${Math.round(height * 0.7)}*pow(max(0,1-${since}/${ENTRANCE_SECONDS}),3)`);
  }
  if (hop > 0 && lines.length > 0) {
    const ends = lines.map(({ start, end }) => ({ at: start, value: end }));
    const settle = 'clip((ld(1)-t)/0.15,0,1)';
    const wave = `abs(sin(PI*${HOPS_PER_SECOND}*(t-ld(0))))`;
    parts.push(
      `-(st(0,${stepExpression(startSteps(lines), 0)});st(1,${stepExpression(ends, 0)});` +
        `${round(hop, 2)}*${settle}*${wave})`,
    );
  }
  return { x, y: parts.join('+').replaceAll('+-', '-') };
}

const startSteps = (spans: Span[]) => spans.map(({ start }) => ({ at: start, value: start }));

/** A `perspective` filter that zooms and shakes the picture with sub-pixel precision. */
export function cameraFilter({ zooms, shakes }: Timeline, fps: number): string | null {
  const active = mergeSpans([...zooms, ...shakes]);
  if (active.length === 0) return null;
  // This filter offers no time variable, only a frame count that starts at 1.
  const clock = `((on-1)/${fps})`;
  const since = (spans: Span[]) => `(${clock}-${stepExpression(startSteps(spans), -99, clock)})`;
  const setup: string[] = [];
  const zoomTerms = ['1'];
  let [shakeX, shakeY] = ['0', '0'];
  if (zooms.length > 0) {
    const attack = 'if(lt(ld(0),0.1),sin(ld(0)*5*PI),exp(-3*(ld(0)-0.1)))';
    setup.push(`st(0,${since(zooms)})`);
    zoomTerms.push(`${ZOOM_AMOUNT}*${attack}*max(0,1-ld(0)/${ZOOM_SECONDS})`);
  }
  if (shakes.length > 0) {
    setup.push(`st(1,${since(shakes)})`);
    setup.push(`st(2,exp(-3*ld(1))*max(0,1-ld(1)/${SHAKE_SECONDS}))`);
    zoomTerms.push(`${SHAKE_COVER}*ld(2)`);
    shakeX = 'min(W,H)*0.018*ld(2)*sin(2*PI*9*ld(1))';
    shakeY = 'min(W,H)*0.011*ld(2)*sin(2*PI*11*ld(1)+1)';
  }
  setup.push(`st(3,1/(${zoomTerms.join('+')}))`);
  const corner = (size: 'W' | 'H', shake: string, far: 0 | 1) => {
    const pivot = size === 'W' ? 0.5 : ZOOM_PIVOT_Y;
    return `'${setup.join(';')};${size}*(${pivot}+(${far}-${pivot})*ld(3))+${shake}'`;
  };
  const [left, right] = [corner('W', shakeX, 0), corner('W', shakeX, 1)];
  const [top, bottom] = [corner('H', shakeY, 0), corner('H', shakeY, 1)];
  const corners = [
    `x0=${left}:y0=${top}:x1=${right}:y1=${top}`,
    `x2=${left}:y2=${bottom}:x3=${right}:y3=${bottom}`,
  ].join(':');
  return `perspective=${corners}:eval=frame:enable='${insideExpression(active)}'`;
}

function mergeSpans(spans: Span[]): Span[] {
  const merged: Span[] = [];
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else merged.push({ ...span });
  }
  return merged;
}
