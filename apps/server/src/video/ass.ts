import type { FontName } from './fonts';

/** ASS colours are blue-green-red. */
export function assColor(hex: string): string {
  const [red, green, blue] = [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)];
  return `&H${blue}${green}${red}&`.toUpperCase();
}

/** Black or white, whichever reads better on the colour. */
export function contrastColor(hex: string): string {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((i) => {
    const channel = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luminance > 0.3 ? '#111111' : '#FFFFFF';
}

const WORD_JOINER = '\u2060';

/** Makes user text safe: braces open override blocks, and a backslash starts an escape like \N. */
export function escapeAss(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replaceAll('\\', `\\${WORD_JOINER}`)
    .replaceAll('{', '\\{')
    .replaceAll('}', '\\}');
}

const px = (value: number) => Number(value.toFixed(1));
/** Override tags take whole numbers for sizes in drawings and clips, decimals elsewhere. */
export const tag = (name: string, ...values: number[]) =>
  values.length === 1 ? `\\${name}${px(values[0] ?? 0)}` : `\\${name}(${values.map(px).join(',')})`;

/** Eases tags to new values between two times, in seconds from the start of the event. */
export const animate = (from: number, to: number, tags: string) =>
  `\\t(${Math.max(0, Math.round(from * 1000))},${Math.max(1, Math.round(to * 1000))},${tags})`;

export const scaleTo = (percent: number) => `\\fscx${percent}\\fscy${percent}`;

/** Drawing commands for a rounded rectangle. */
export function roundedBox(width: number, height: number, radius: number): string {
  const [w, h, r] = [width, height, Math.min(radius, height / 2, width / 2)].map(Math.round) as [
    number,
    number,
    number,
  ];
  const k = Math.round(r * 0.45);
  return [
    `m ${r} 0 l ${w - r} 0 b ${w - k} 0 ${w} ${k} ${w} ${r}`,
    `l ${w} ${h - r} b ${w} ${h - k} ${w - k} ${h} ${w - r} ${h}`,
    `l ${r} ${h} b ${k} ${h} 0 ${h - k} 0 ${h - r}`,
    `l 0 ${r} b 0 ${k} ${k} 0 ${r} 0`,
  ].join(' ');
}

export interface AssEvent {
  layer: number;
  start: number;
  end: number;
  /** Override tags without the braces. */
  tags: string;
  /** Escaped text or drawing commands. */
  text: string;
}

function timestamp(seconds: number): string {
  const total = Math.round(seconds * 100);
  const pad = (value: number) => String(Math.floor(value)).padStart(2, '0');
  const clock = [Math.floor(total / 360_000), pad((total / 6000) % 60), pad((total / 100) % 60)];
  return `${clock.join(':')}.${pad(total % 100)}`;
}

/** The matrix line matches the video's own. Without it FFmpeg shifts every caption colour. */
export function assDocument(
  frame: { width: number; height: number },
  font: FontName,
  events: AssEvent[],
): string {
  const style = [
    ...['Default', font, 80, '&H00FFFFFF', '&H00FFFFFF', '&H00000000', '&H00000000'],
    ...[0, 0, 0, 0, 100, 100, 0, 0, 1, 0, 0, 5, 0, 0, 0, 1],
  ];
  const lines = events.map(
    ({ layer, start, end, tags, text }) =>
      `Dialogue: ${layer},${timestamp(start)},${timestamp(end)},Default,,0,0,0,,{${tags}}${text}`,
  );
  return `[Script Info]
ScriptType: v4.00+
YCbCr Matrix: TV.709
PlayResX: ${frame.width}
PlayResY: ${frame.height}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: ${style.join(',')}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lines.join('\n')}
`;
}
