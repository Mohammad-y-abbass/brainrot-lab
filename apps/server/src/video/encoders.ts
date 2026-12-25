import type { AppSettings, RenderQuality } from '@brainrot-lab/shared';

export type HardwareEncoder = Exclude<AppSettings['hardwareEncoding'], 'off' | 'auto'>;

export interface VideoEncoder {
  /** Go before the inputs. */
  globalArgs: string[];
  /** Last step of the filter graph, hands frames over in the layout the encoder wants. */
  filter: string;
  outputArgs: (quality: RenderQuality) => string[];
}

type PerQuality = Record<RenderQuality, string>;

export const SOFTWARE: VideoEncoder = {
  globalArgs: [],
  filter: 'format=yuv420p',
  outputArgs: (quality) => {
    const preset: PerQuality = { draft: 'ultrafast', standard: 'veryfast', high: 'medium' };
    const crf: PerQuality = { draft: '26', standard: '20', high: '17' };
    return ['-c:v', 'libx264', '-preset', preset[quality], '-crf', crf[quality]];
  },
};

const LEVEL: PerQuality = { draft: '30', standard: '23', high: '19' };

export const H264_HARDWARE: Record<HardwareEncoder, VideoEncoder> = {
  nvenc: {
    globalArgs: [],
    filter: 'format=yuv420p',
    outputArgs: (quality) => [
      ...['-c:v', 'h264_nvenc', '-preset', quality === 'high' ? 'p6' : 'p4'],
      ...['-rc', 'vbr', '-cq', LEVEL[quality], '-b:v', '0'],
    ],
  },
  qsv: {
    globalArgs: [],
    filter: 'format=nv12',
    outputArgs: (quality) => ['-c:v', 'h264_qsv', '-global_quality', LEVEL[quality]],
  },
  vaapi: {
    globalArgs: ['-vaapi_device', '/dev/dri/renderD128'],
    filter: 'format=nv12,hwupload',
    outputArgs: (quality) => ['-c:v', 'h264_vaapi', '-rc_mode', 'CQP', '-qp', LEVEL[quality]],
  },
  videotoolbox: {
    globalArgs: [],
    filter: 'format=yuv420p',
    outputArgs: (quality) => {
      const bitrate: PerQuality = { draft: '3M', standard: '10M', high: '18M' };
      return ['-c:v', 'h264_videotoolbox', '-b:v', bitrate[quality]];
    },
  },
};

/** Encoders to try in order. Software always comes last, it works everywhere. */
export function encoderCandidates(
  setting: AppSettings['hardwareEncoding'],
  available: HardwareEncoder[],
): VideoEncoder[] {
  if (setting === 'off') return [SOFTWARE];
  const chosen =
    setting === 'auto' ? available.slice(0, 1) : available.filter((e) => e === setting);
  return [...chosen.map((name) => H264_HARDWARE[name]), SOFTWARE];
}
