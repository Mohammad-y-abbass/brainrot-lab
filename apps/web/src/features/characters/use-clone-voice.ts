import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { applyServerEvent } from '@/lib/events';

/** Clones a character's saved voice sample with the default voice service. */
export function useCloneVoice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.characters.cloneVoice,
    onSuccess: (character) => applyServerEvent(client, { type: 'character', character }),
  });
}
