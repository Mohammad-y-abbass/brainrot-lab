import crypto from 'node:crypto';
import fs from 'node:fs';
import { readdir, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SynthesizedAudio, SynthesizeInput } from '../ai/types';
import type { ProviderService } from './providers';

const FORMATS: SynthesizedAudio['format'][] = ['mp3', 'wav', 'ogg'];
const DAY_MS = 86_400_000;

/** Text to speech with a disk cache, so re-rendering after a small edit is fast and free. */
export class SpeechService {
  constructor(
    private readonly providers: ProviderService,
    private readonly dir: string,
  ) {
    fs.mkdirSync(dir, { recursive: true });
  }

  /** Returns the path of a cached audio file. */
  async speak(providerId: string, input: SynthesizeInput, signal?: AbortSignal): Promise<string> {
    const provider = this.providers.resolve('tts', providerId);
    const key = crypto
      .createHash('sha256')
      .update(
        JSON.stringify([
          provider.id,
          provider.model,
          input.voiceId,
          input.speed,
          input.emotion,
          input.text,
        ]),
      )
      .digest('hex');
    for (const format of FORMATS) {
      const cached = path.join(this.dir, `${key}.${format}`);
      if (fs.existsSync(cached)) {
        await utimes(cached, new Date(), new Date());
        return cached;
      }
    }
    const audio = await this.providers.tts(provider.id).synthesize(input, { signal });
    const file = path.join(this.dir, `${key}.${audio.format}`);
    const temporary = `${file}.${crypto.randomUUID()}.part`;
    await writeFile(temporary, audio.data);
    await rename(temporary, file);
    return file;
  }

  async prune(maxAgeDays = 30): Promise<void> {
    const cutoff = Date.now() - maxAgeDays * DAY_MS;
    for (const name of await readdir(this.dir)) {
      const file = path.join(this.dir, name);
      if ((await stat(file)).mtimeMs < cutoff) await rm(file, { force: true });
    }
  }
}
