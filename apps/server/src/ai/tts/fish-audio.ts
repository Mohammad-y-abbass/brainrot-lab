import type { Emotion, VoiceInfo } from '@brainrot-lab/shared';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { endpointOf, findProviderType } from '../catalog';
import { bearer, GENERATION_TIMEOUT_MS, HttpClient } from '../http/client';
import type { Connection, TtsClient } from '../types';
import { toAudio } from './audio';

const MODELS = ['s3-pro', 's3-pro-free', 'drama-3', 's2.1-pro', 's2.1-pro-free', 's2-pro'];

const voiceSchema = z.object({
  _id: z.string(),
  title: z.string().nullish(),
  description: z.string().nullish(),
  type: z.string().nullish(),
  state: z.string().nullish(),
  languages: z.array(z.string()).nullish(),
  samples: z.array(z.object({ audio: z.string().nullish() })).nullish(),
});
const voiceListSchema = z.object({ items: z.array(voiceSchema) });

export function fishAudioClient(connection: Connection): TtsClient {
  const http = new HttpClient({
    connection,
    baseUrl: endpointOf('tts', connection),
    authorize: bearer,
  });
  const model = connection.model || findProviderType('tts', connection.type).defaultModel || '';

  return {
    async synthesize({ text, voiceId, speed, emotion }, options) {
      const audio = await http.bytes('/v1/tts', {
        method: 'POST',
        headers: { model },
        json: {
          text: withEmotion(text, emotion, model),
          reference_id: voiceId,
          format: 'mp3',
          normalize: true,
          latency: 'normal',
          // The free models refuse any other speed.
          prosody: { speed: model.endsWith('-free') ? 1 : speed, normalize_loudness: true },
        },
        timeoutMs: GENERATION_TIMEOUT_MS,
        ...options,
      });
      return toAudio(connection.name, audio);
    },

    /** The user's own voices first, then the most popular public ones. */
    async listVoices(options) {
      const [own, popular] = await Promise.all([
        http.json('/model?self=true&page_size=100', voiceListSchema, options),
        http.json('/model?sort_by=task_count&page_size=100', voiceListSchema, options),
      ]);
      const ownIds = new Set(own.items.map(({ _id }) => _id));
      return [
        ...own.items.filter(isUsable).map((voice) => toVoice(voice, true)),
        ...popular.items
          .filter((voice) => isUsable(voice) && !ownIds.has(voice._id))
          .map((voice) => toVoice(voice, false)),
      ];
    },

    /** Reads the user's voices, not the credit balance: that needs a billing permission. */
    async test(options) {
      await http.json('/model?self=true&page_size=1', voiceListSchema, options);
      return 'Connected.';
    },

    async cloneVoice({ name, description, file, filename, mime }, options) {
      const form = new FormData();
      form.set('type', 'tts');
      form.set('title', name);
      form.set('train_mode', 'fast');
      form.set('visibility', 'private');
      form.set('enhance_audio_quality', 'true');
      if (description) form.set('description', description);
      form.append('voices', new Blob([new Uint8Array(file)], { type: mime }), filename);
      const voice = await http.json('/model', voiceSchema, {
        method: 'POST',
        form,
        timeoutMs: GENERATION_TIMEOUT_MS,
        ...options,
      });
      if (voice.state === 'failed') {
        throw new AppError('provider', `${connection.name} couldn't learn this voice.`);
      }
      return toVoice(voice, true);
    },

    async deleteVoice(voiceId, options) {
      await http.bytes(`/model/${encodeURIComponent(voiceId)}`, { method: 'DELETE', ...options });
    },

    listModels: async () => MODELS.map((id) => ({ id, name: id })),
  };
}

type FishVoice = z.infer<typeof voiceSchema>;

const isUsable = ({ type, state }: FishVoice) => type !== 'svc' && state !== 'failed';

function toVoice(voice: FishVoice, cloned: boolean): VoiceInfo {
  return {
    id: voice._id,
    name: voice.title || voice._id,
    language: voice.languages?.join(', ') || null,
    description: voice.description || null,
    previewUrl: voice.samples?.find(({ audio }) => audio)?.audio ?? null,
    cloned,
  };
}

/** S2 and later read stage directions in square brackets. Whispering changed in S3. */
function withEmotion(text: string, emotion: Emotion, model: string): string {
  if (emotion === 'neutral') return text;
  if (emotion !== 'whisper') return `[${emotion}] ${text}`;
  return model.startsWith('s2') ? `[whispering] ${text}` : `<whisper>${text}</whisper>`;
}
