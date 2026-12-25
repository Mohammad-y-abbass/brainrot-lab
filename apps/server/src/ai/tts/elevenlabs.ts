import type { Emotion, VoiceInfo } from '@brainrot-lab/shared';
import { z } from 'zod';
import { endpointOf, findProviderType } from '../catalog';
import { GENERATION_TIMEOUT_MS, HttpClient } from '../http/client';
import type { Connection, TtsClient } from '../types';
import { toAudio } from './audio';

const MIN_SPEED = 0.7;
const MAX_SPEED = 1.2;
const MAX_VOICE_PAGES = 5;

const AUDIO_TAGS: Record<Emotion, string> = {
  neutral: '',
  happy: '[happy] ',
  excited: '[excited] ',
  angry: '[angry] ',
  sad: '[sad] ',
  surprised: '[surprised] ',
  sarcastic: '[sarcastic] ',
  whisper: '[whispers] ',
};

const voicePageSchema = z.object({
  voices: z.array(
    z.object({
      voice_id: z.string(),
      name: z.string().nullish(),
      description: z.string().nullish(),
      category: z.string().nullish(),
      preview_url: z.string().nullish(),
      labels: z.record(z.string(), z.string().nullable()).nullish(),
    }),
  ),
  has_more: z.boolean().nullish(),
  next_page_token: z.string().nullish(),
});

const modelsSchema = z.array(
  z.object({
    model_id: z.string(),
    name: z.string().nullish(),
    can_do_text_to_speech: z.boolean().nullish(),
  }),
);

export function elevenLabsClient(connection: Connection): TtsClient {
  const http = new HttpClient({
    connection,
    baseUrl: endpointOf('tts', connection),
    authorize: (apiKey) => ({ 'xi-api-key': apiKey }),
  });
  const model = connection.model || findProviderType('tts', connection.type).defaultModel || '';

  return {
    async synthesize({ text, voiceId, speed, emotion }, options) {
      const path = `/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
      const audio = await http.bytes(`${path}?output_format=mp3_44100_128`, {
        method: 'POST',
        json: {
          // Older models would read the tag out loud.
          text: /^eleven_v[34]/.test(model) ? AUDIO_TAGS[emotion] + text : text,
          model_id: model,
          voice_settings: { speed: Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed)) },
        },
        timeoutMs: GENERATION_TIMEOUT_MS,
        ...options,
      });
      return toAudio(connection.name, audio);
    },

    async listVoices(options) {
      const voices: VoiceInfo[] = [];
      let token: string | null | undefined;
      for (let page = 0; page < MAX_VOICE_PAGES; page++) {
        const query = new URLSearchParams({ page_size: '100', include_total_count: 'false' });
        if (token) query.set('next_page_token', token);
        const result = await http.json(`/v2/voices?${query}`, voicePageSchema, options);
        voices.push(...result.voices.map(toVoice));
        token = result.next_page_token;
        if (!result.has_more || !token) break;
      }
      return voices;
    },

    /** Reading one voice needs the same permission as using them, and costs nothing. */
    async test(options) {
      await http.json('/v2/voices?page_size=1', voicePageSchema, options);
      return 'Connected.';
    },

    async cloneVoice({ name, description, file, filename, mime }, options) {
      const form = new FormData();
      form.set('name', name);
      if (description) form.set('description', description);
      form.append('files', new Blob([new Uint8Array(file)], { type: mime }), filename);
      const { voice_id: id } = await http.json(
        '/v1/voices/add',
        z.object({ voice_id: z.string() }),
        { method: 'POST', form, timeoutMs: GENERATION_TIMEOUT_MS, ...options },
      );
      return {
        id,
        name,
        language: null,
        description: description || null,
        previewUrl: null,
        cloned: true,
      };
    },

    async deleteVoice(voiceId, options) {
      const path = `/v1/voices/${encodeURIComponent(voiceId)}`;
      await http.bytes(path, { method: 'DELETE', ...options });
    },

    async listModels(options) {
      const models = await http.json('/v1/models', modelsSchema, options);
      return models
        .filter((item) => item.can_do_text_to_speech !== false)
        .map(({ model_id: id, name }) => ({ id, name: name || id }));
    },
  };
}

function toVoice(voice: z.infer<typeof voicePageSchema>['voices'][number]): VoiceInfo {
  const { language, accent, gender, age } = voice.labels ?? {};
  return {
    id: voice.voice_id,
    name: voice.name || voice.voice_id,
    language: language || null,
    description: voice.description || [accent, gender, age].filter(Boolean).join(', ') || null,
    previewUrl: voice.preview_url || null,
    cloned: voice.category === 'cloned',
  };
}
