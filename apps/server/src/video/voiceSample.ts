import { runFfmpeg } from './ffmpeg';

/** More than two minutes doesn't improve a clone. */
const MAX_SECONDS = 120;
const SAMPLE_RATE = 44_100;

const SILENCE = 'start_periods=1:start_threshold=-45dB:start_silence=0.1:detection=peak';

/** Writes the MP3 format and loudness that voice cloning services recommend. */
export async function prepareVoiceSample(inPath: string, outPath: string): Promise<void> {
  const filters = [
    'highpass=f=70',
    // silenceremove only trims the start reliably, so the end is trimmed in reverse.
    `silenceremove=${SILENCE}`,
    `atrim=duration=${MAX_SECONDS}`,
    'areverse',
    `silenceremove=${SILENCE}`,
    'areverse',
    'loudnorm=I=-20:TP=-3:LRA=11',
    `aresample=${SAMPLE_RATE}`,
  ];
  const format = ['-ac', '1', '-c:a', 'libmp3lame', '-b:a', '192k', '-map_metadata', '-1'];
  await runFfmpeg(['-i', inPath, '-vn', '-af', filters.join(','), ...format, outPath]);
}
