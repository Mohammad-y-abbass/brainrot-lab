import type { Character } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { Check, CircleDashed, MicOff, Power } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { queries } from '@/lib/queries';
import { useCloneVoice } from './use-clone-voice';
import { useVoiceInfo } from './voice-state';

const ICONS = { ready: Check, off: Power, sample: CircleDashed, none: MicOff } as const;

/** Where a character's voice stands, with the one step that moves it forward. */
export function VoiceStatus({ character, onEdit }: { character: Character; onEdit: () => void }) {
  const { data: status } = useQuery(queries.status());
  const clone = useCloneVoice();
  const { state, text } = useVoiceInfo()(character);
  const Icon = ICONS[state];
  const cloneNow = () =>
    clone.mutate(character.id, {
      onError: (error) =>
        toast.error(`Couldn’t clone ${character.name}’s voice`, {
          description: errorMessage(error),
        }),
    });
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
      <span
        className={cn(
          'flex items-center gap-1.5 text-sm',
          state === 'ready' ? 'text-ok' : state === 'off' ? 'text-danger' : 'text-ink-soft',
        )}
      >
        <Icon aria-hidden className="size-4 shrink-0" />
        {clone.isPending ? 'Learning the voice' : text}
      </span>
      {state === 'off' && (
        <Link to="/settings/voices" className="hit text-sm underline">
          Turn it on
        </Link>
      )}
      {state === 'none' && (
        <Button size="sm" onClick={onEdit}>
          Add a voice sample
        </Button>
      )}
      {state === 'sample' && status?.setup.tts && (
        <Button size="sm" loading={clone.isPending} onClick={cloneNow}>
          Clone voice
        </Button>
      )}
      {state === 'sample' && status && !status.setup.tts && (
        <Link to="/settings/voices" className="hit text-sm underline">
          Connect a voice service
        </Link>
      )}
    </div>
  );
}
