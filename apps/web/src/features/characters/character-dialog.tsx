import type { Character } from '@brainrot-lab/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/feedback';
import { ApiError, api, errorMessage } from '@/lib/api';
import { stopAudio } from '@/lib/audio';
import { applyServerEvent } from '@/lib/events';
import { queries } from '@/lib/queries';
import { CharacterForm, type CharacterSubmit, type WorkPart } from './character-form';
import { CharacterReady } from './character-ready';
import { useCharacters } from './use-characters';
import { useCloneVoice } from './use-clone-voice';
import { useUnsavedSample } from './use-unsaved-sample';

const WORK: { part: WorkPart; label: string }[] = [
  { part: 'picture', label: 'Preparing the picture' },
  { part: 'mouth', label: 'Preparing the picture' },
  { part: 'sample', label: 'Saving the voice sample' },
];

interface CharacterDialogProps {
  /** The character to edit, "new" to add one, null when closed. */
  target: Character | 'new' | null;
  onClose: () => void;
  onSaved?: (character: Character) => void;
}

/** Add or edit a character without leaving the page it was opened from. */
export function CharacterDialog({ target, ...props }: CharacterDialogProps) {
  if (!target) return null;
  const existing = target === 'new' ? null : target;
  return <OpenDialog key={existing?.id ?? 'new'} existing={existing} {...props} />;
}

function OpenDialog({
  existing,
  onClose,
  onSaved,
}: Omit<CharacterDialogProps, 'target'> & { existing: Character | null }) {
  const formId = useId();
  const client = useQueryClient();
  const { list, byId } = useCharacters();
  const { data: status } = useQuery(queries.status());
  const [working, setWorking] = useState<Partial<Record<WorkPart, boolean>>>({});
  const setBusy = useCallback(
    (part: WorkPart, busy: boolean) => setWorking((now) => ({ ...now, [part]: busy })),
    [],
  );
  const busyWith = WORK.find(({ part }) => working[part]);
  const [saved, setSaved] = useState<Character | null>(null);
  const clone = useCloneVoice();
  const sample = useUnsavedSample();

  const save = useMutation({
    mutationFn: ({ change }: CharacterSubmit) =>
      sample.keepIfSaved(
        'id' in change
          ? api.characters.update(change.id, change.patch)
          : api.characters.create(change.input),
      ),
    onSuccess: (character, { hasNewSample }) => {
      applyServerEvent(client, { type: 'character', character });
      onSaved?.(character);
      if (existing && !hasNewSample) return onClose();
      setSaved(character);
      if (hasNewSample && status?.setup.tts) clone.mutate(character.id);
    },
  });

  const close = () => {
    stopAudio();
    onClose();
  };
  if (saved) {
    return (
      <Dialog
        open
        onOpenChange={(open) => !open && close()}
        title={existing ? `${saved.name} is updated` : `Meet ${saved.name}`}
        size="md"
        footer={
          <Button variant="primary" onClick={close}>
            {clone.isPending ? 'Carry on without waiting' : 'Done'}
          </Button>
        }
      >
        <CharacterReady
          character={byId.get(saved.id) ?? clone.data ?? saved}
          cloning={clone.isPending}
          error={clone.error}
          onRetry={() => clone.mutate(saved.id)}
        />
      </Dialog>
    );
  }
  const hasFieldErrors =
    save.error instanceof ApiError && Object.keys(save.error.fields).length > 0;
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && close()}
      title={existing ? `Edit ${existing.name}` : 'Add a character'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            form={formId}
            loading={save.isPending}
            disabled={busyWith !== undefined}
          >
            {busyWith ? busyWith.label : existing ? 'Save changes' : 'Add character'}
          </Button>
        </>
      }
    >
      {save.error && !hasFieldErrors && (
        <Notice tone="danger" className="mb-5">
          {errorMessage(save.error)}
        </Notice>
      )}
      <CharacterForm
        id={formId}
        existing={existing}
        startPosition={list.length % 2 === 0 ? 'left' : 'right'}
        error={save.error}
        onBusy={setBusy}
        onSample={sample.set}
        onSubmit={(submit) => {
          const nothingChanged = 'id' in submit.change && !Object.keys(submit.change.patch).length;
          if (nothingChanged) close();
          else save.mutate(submit);
        }}
      />
    </Dialog>
  );
}
