import type { AppSettings, ProviderKind } from '@brainrot-lab/shared';

interface KindCopy {
  title: string;
  intro: string;
  add: string;
  empty: string;
  /** Setting that holds the default for this kind. */
  defaultKey: Extract<keyof AppSettings, 'defaultLlmId' | 'defaultTtsId'>;
}

export const KIND_COPY: Record<ProviderKind, KindCopy> = {
  llm: {
    title: 'AI models',
    intro:
      'These write scripts, rewrite lines and suggest titles. Connect one with your key, then choose which of its models to use.',
    add: 'Add an AI model',
    empty: 'Pick one to start writing with AI.',
    defaultKey: 'defaultLlmId',
  },
  tts: {
    title: 'Voices',
    intro: 'These learn a character’s voice from your sample and speak their lines.',
    add: 'Add a voice service',
    empty: 'Characters need a voice service before you can render.',
    defaultKey: 'defaultTtsId',
  },
};
