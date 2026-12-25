import { type FileHandle, open } from 'node:fs/promises';

export const SAMPLE_RATE = 48_000;
const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;

/** Header of a 16-bit PCM WAV file. */
export function wavHeader(sampleCount: number, sampleRate: number, channels: number): Buffer {
  const frameBytes = channels * BYTES_PER_SAMPLE;
  const dataBytes = sampleCount * frameBytes;
  const header = Buffer.alloc(HEADER_BYTES);
  header.write('RIFF', 0);
  header.writeUInt32LE(HEADER_BYTES - 8 + dataBytes, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * frameBytes, 28);
  header.writeUInt16LE(frameBytes, 32);
  header.writeUInt16LE(BYTES_PER_SAMPLE * 8, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);
  return header;
}

export function toSamples(pcm: Buffer): Int16Array {
  const samples = new Int16Array(pcm.length >> 1);
  for (let i = 0; i < samples.length; i++) samples[i] = pcm.readInt16LE(i * BYTES_PER_SAMPLE);
  return samples;
}

const clampSample = (value: number) => Math.max(-32_768, Math.min(32_767, Math.round(value)));

/**
 * A mono track of fixed length on disk that clips are mixed into at exact sample positions.
 * This keeps audio in sync however long the video is, without holding it in memory.
 */
export class WavTrack {
  private constructor(
    private readonly file: FileHandle,
    private readonly samples: number,
  ) {}

  static async create(path: string, seconds: number): Promise<WavTrack> {
    const samples = Math.ceil(seconds * SAMPLE_RATE);
    const file = await open(path, 'w+');
    await file.truncate(HEADER_BYTES + samples * BYTES_PER_SAMPLE);
    await file.write(wavHeader(samples, SAMPLE_RATE, 1), 0, HEADER_BYTES, 0);
    return new WavTrack(file, samples);
  }

  /** Adds a clip at a time in seconds. Whatever runs past the end is dropped. */
  async mix(clip: Int16Array, at: number, gain: number): Promise<void> {
    const first = Math.round(at * SAMPLE_RATE);
    const length = Math.min(clip.length, this.samples - first);
    if (length <= 0) return;
    const mixed = await this.read(at, length / SAMPLE_RATE);
    const bytes = Buffer.alloc(length * BYTES_PER_SAMPLE);
    for (let i = 0; i < length; i++) {
      const value = (mixed[i] ?? 0) + (clip[i] ?? 0) * gain;
      bytes.writeInt16LE(clampSample(value), i * BYTES_PER_SAMPLE);
    }
    await this.file.write(bytes, 0, bytes.length, HEADER_BYTES + first * BYTES_PER_SAMPLE);
  }

  /** Samples from a time in seconds, fewer when the track ends first. */
  async read(at: number, seconds: number): Promise<Int16Array> {
    const first = Math.round(at * SAMPLE_RATE);
    const length = Math.min(Math.round(seconds * SAMPLE_RATE), this.samples - first);
    if (length <= 0) return new Int16Array();
    const bytes = Buffer.alloc(length * BYTES_PER_SAMPLE);
    await this.file.read(bytes, 0, bytes.length, HEADER_BYTES + first * BYTES_PER_SAMPLE);
    return toSamples(bytes);
  }

  close(): Promise<void> {
    return this.file.close();
  }
}
