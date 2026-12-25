import type { ScriptLine } from '@brainrot-lab/shared';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { playAudio, stopAudio, usePlayer } from '@/lib/audio';
import { useVoiceInfo } from '../../characters/voice-state';
import { useEditorContext } from '../state/context';

const NOBODY = { state: 'none', text: 'The character was deleted' } as const;

/** Speaks a line in its character's voice while the stage plays along. */
export function useHearLine(line: ScriptLine) {
  const { characters, playback } = useEditorContext();
  const key = `line-${line.id}`;
  const active = usePlayer((state) => state.current === key);
  const loading = usePlayer((state) => state.current === key && state.loading);
  const character = characters.get(line.characterId);
  const voiceOf = useVoiceInfo();

  const toggle = async () => {
    if (active) {
      stopAudio();
      playback.pause();
      return;
    }
    const voice = character?.voice;
    const { state, text } = character ? voiceOf(character) : NOBODY;
    if (!voice || state !== 'ready') {
      toast.error(`${character?.name ?? 'This character'} can’t speak yet`, {
        description: `${text}. Change that in the Cast panel or under Settings, Voices.`,
      });
      return;
    }
    try {
      const { providerId, voiceId, speed } = voice;
      const duration = await playAudio(key, () =>
        api.speak({ providerId, voiceId, speed, text: line.text.trim(), emotion: line.emotion }),
      );
      if (duration !== null) playback.playLine(line.id, duration);
    } catch (error) {
      toast.error('Couldn’t play this line', { description: errorMessage(error) });
    }
  };
  return { playing: active, loading, toggle };
}
