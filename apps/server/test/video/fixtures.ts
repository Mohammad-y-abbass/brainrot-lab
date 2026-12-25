import { videoSettingsSchema, type WordTiming } from '@brainrot-lab/shared';
import type { SceneLine } from '../../src/video/types';

export function sceneLine(text: string, options: Partial<SceneLine> = {}): SceneLine {
  const tokens = text.split(' ');
  const duration = options.duration ?? tokens.length * 0.5;
  const step = duration / tokens.length;
  const words: WordTiming[] = tokens.map((word, index) => ({
    word,
    start: index * step,
    end: (index + 1) * step,
  }));
  return {
    ...{ characterId: 'a', text, emphasis: false, audioPath: '/none.wav', duration, words },
    ...options,
  };
}

export const settings = (overrides: Record<string, unknown> = {}) =>
  videoSettingsSchema.parse({ lineGap: 0.5, ...overrides });
