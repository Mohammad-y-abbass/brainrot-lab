import { AppError } from '../../lib/errors';
import type { SynthesizedAudio } from '../types';

/** Trusts the bytes rather than the requested format: servers don't always honour it. */
export function toAudio(name: string, data: Uint8Array): SynthesizedAudio {
  const format = detectFormat(data);
  if (format) return { data, format };
  throw new AppError(
    'provider',
    data.length === 0
      ? `${name} returned no audio. Try different text or another voice.`
      : `${name} didn't return MP3, WAV or Ogg audio.`,
  );
}

function detectFormat(data: Uint8Array): SynthesizedAudio['format'] | null {
  const magic = Buffer.from(data.subarray(0, 4)).toString('latin1');
  if (magic === 'RIFF') return 'wav';
  if (magic === 'OggS') return 'ogg';
  const [first = 0, second = 0] = data;
  const isMpegFrame = first === 0xff && (second & 0xe0) === 0xe0;
  return magic.startsWith('ID3') || isMpegFrame ? 'mp3' : null;
}
