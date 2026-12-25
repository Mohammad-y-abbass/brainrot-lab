import type { Character, VoiceRef } from '@brainrot-lab/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/feedback';
import { api, errorMessage } from '@/lib/api';
import { playAudio, stopAudio, usePlayer } from '@/lib/audio';
import { applyServerEvent } from '@/lib/events';
import { Bubble } from '../editor/script/bubble';
import { TypingDots } from '../editor/script/typing';
import { CharacterArt } from '../stage/character-art';
import { SpeedSlider } from './speed-slider';
import { CloningNote } from './voice-field';

interface CharacterReadyProps {
  character: Character;
  cloning: boolean;
  error: Error | null;
  onRetry: () => void;
}

/** The end of adding someone: they step onto the stage and say their first line. */
export function CharacterReady({ character, cloning, error, onRetry }: CharacterReadyProps) {
  const { id, name, voice } = character;
  const playing = usePlayer((state) => state.current === `ready-${id}`);
  const client = useQueryClient();
  const speed = useMutation({
    mutationFn: (next: VoiceRef) => api.characters.update(id, { voice: next }),
    onSuccess: (updated) => applyServerEvent(client, { type: 'character', character: updated }),
    onError: (failure) =>
      toast.error('The speed wasn’t saved', { description: errorMessage(failure) }),
  });
  const line = `Hi, I’m ${name}. This is how I sound.`;
  const hear = () => {
    if (!voice) return;
    if (playing) return stopAudio();
    const { providerId, voiceId, speed } = voice;
    playAudio(`ready-${id}`, () => api.speak({ providerId, voiceId, speed, text: line })).catch(
      (failure: unknown) =>
        toast.error(`Couldn’t play ${name}’s voice`, { description: errorMessage(failure) }),
    );
  };
  return (
    <div>
      <div className="flex h-72 items-end bg-sunken gap-3 overflow-hidden rounded-2xl px-5 sm:h-80 sm:px-8">
        <div className="flex h-[88%] min-w-0 flex-1 animate-pop-up items-end justify-end">
          <CharacterArt character={character} />
        </div>
        <Bubble solid className="mb-24 max-w-[52%] px-4 py-3 text-lg">
          {cloning ? <TypingDots label={`Learning ${name}’s voice`} /> : `Hi, I’m ${name}.`}
        </Bubble>
      </div>
      <div aria-live="polite" className="mt-5">
        {cloning && (
          <p className="text-ink-soft">
            Learning {name}’s voice from the sample. This usually takes under a minute.
          </p>
        )}
        {error && !cloning && (
          <Notice
            tone="danger"
            action={
              <Button size="sm" onClick={onRetry}>
                Try again
              </Button>
            }
          >
            {name} and the voice sample are saved, but the voice wasn’t cloned.{' '}
            {errorMessage(error)}
          </Notice>
        )}
        {!cloning && !error && voice && (
          <div className="flex flex-col gap-4">
            <Button className="self-start" onClick={hear}>
              <Volume2 aria-hidden /> {playing ? 'Stop' : 'Hear it'}
            </Button>
            <SpeedSlider voice={voice} onChange={(next) => speed.mutate(next)} />
          </div>
        )}
        {!cloning && !error && !voice && character.voiceSampleAssetId && <CloningNote />}
      </div>
    </div>
  );
}
