import type { Character } from '@brainrot-lab/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '@/components/ui/button';
import { confirm } from '@/components/ui/confirm';
import { EmptyState, LoadError, Skeleton } from '@/components/ui/feedback';
import { api, errorMessage } from '@/lib/api';
import { refreshSetup } from '@/lib/events';
import { queries } from '@/lib/queries';
import { CharacterDialog } from '../characters/character-dialog';
import { useVoiceInfo } from '../characters/voice-state';
import { VoiceStatus } from '../characters/voice-status';
import { CharacterArt } from '../stage/character-art';
import { PlayButton } from './play-button';

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5';

export function CharacterSection() {
  const { data: characters, error, refetch } = useQuery(queries.characters());
  const [target, setTarget] = useState<Character | 'new' | null>(null);
  const newButton = (
    <Button variant="primary" onClick={() => setTarget('new')}>
      <Plus aria-hidden /> Add a character
    </Button>
  );
  if (error && !characters) {
    return <LoadError what="your characters" error={error} onRetry={refetch} />;
  }
  return (
    <>
      {!characters && (
        <div className={GRID}>
          <Skeleton className="aspect-square rounded-2xl" />
          <Skeleton className="aspect-square rounded-2xl" />
        </div>
      )}
      {characters?.length === 0 && (
        <EmptyState title="Nobody here yet" action={newButton}>
          Characters say the lines in your videos. Add a picture of anyone or anything, give it a
          name, and let it speak from a short voice sample.
        </EmptyState>
      )}
      {characters && characters.length > 0 && (
        <>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-ink-soft">Everyone who can talk in your videos.</p>
            {newButton}
          </div>
          <ul className={GRID}>
            {characters.map((character) => (
              <CharacterTile
                key={character.id}
                character={character}
                onEdit={() => setTarget(character)}
              />
            ))}
          </ul>
        </>
      )}
      <CharacterDialog target={target} onClose={() => setTarget(null)} />
    </>
  );
}

function CharacterTile({ character, onEdit }: { character: Character; onEdit: () => void }) {
  const client = useQueryClient();
  const removal = useMutation({
    mutationFn: api.characters.remove,
    onSuccess: () => {
      refreshSetup(client);
      return client.invalidateQueries({ queryKey: queries.characters().queryKey });
    },
    onError: (error) =>
      toast.error('Couldn’t delete the character', { description: errorMessage(error) }),
  });
  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${character.name}?`,
      body: 'Lines they already have will need a new speaker.',
      action: 'Delete character',
      danger: true,
    });
    if (ok) removal.mutate(character.id);
  };
  const { name, persona, voice } = character;
  const voiceOf = useVoiceInfo();
  return (
    <li className="group relative min-w-0">
      <button
        type="button"
        aria-label={`Edit ${name}`}
        onClick={onEdit}
        className="block w-full rounded-2xl text-left"
      >
        <span className="flex aspect-square items-end justify-center overflow-hidden rounded-2xl bg-surface px-3 pt-5">
          <CharacterArt character={character} />
        </span>
        <span className="mt-3 block truncate font-display text-lg group-hover:underline">
          {name}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-ink-soft text-sm">{persona}</span>
      </button>
      <div className="mt-2 flex items-start justify-between gap-1">
        <VoiceStatus character={character} onEdit={onEdit} />
        <span className="-mt-1.5 flex shrink-0">
          {voice && voiceOf(character).state === 'ready' && (
            <PlayButton
              id={`character-${character.id}`}
              name={`${name}’s voice`}
              url={() =>
                api.speak({
                  providerId: voice.providerId,
                  voiceId: voice.voiceId,
                  speed: voice.speed,
                  text: `Hi, I’m ${name}. This is how I sound.`,
                })
              }
            />
          )}
          <IconButton label={`Delete ${name}`} onClick={remove}>
            <Trash2 aria-hidden />
          </IconButton>
        </span>
      </div>
    </li>
  );
}
