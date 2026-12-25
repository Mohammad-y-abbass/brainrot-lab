import type { ProviderConfig, ProviderInput } from '@brainrot-lab/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { confirm } from '@/components/ui/confirm';
import { api, errorMessage } from '@/lib/api';
import { refreshSetup } from '@/lib/events';
import { queries } from '@/lib/queries';

export function useProviderActions() {
  const client = useQueryClient();
  /** A changed provider can change what is set up, and which models and voices it offers. */
  const refresh = (id?: string) => {
    if (id) {
      void client.invalidateQueries({ queryKey: queries.models(id).queryKey });
      void client.invalidateQueries({ queryKey: queries.voices(id).queryKey });
    }
    refreshSetup(client);
    void client.invalidateQueries({ queryKey: queries.settings().queryKey });
    return client.invalidateQueries({ queryKey: queries.providers().queryKey });
  };

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<ProviderInput> }) =>
      api.providers.update(id, patch),
    onSuccess: ({ id }) => refresh(id),
    onError: (error) => toast.error('That wasn’t saved', { description: errorMessage(error) }),
  });
  const removal = useMutation({
    mutationFn: api.providers.remove,
    onSuccess: () => refresh(),
    onError: (error) => toast.error('Couldn’t remove it', { description: errorMessage(error) }),
  });
  const remove = async (provider: ProviderConfig) => {
    const ok = await confirm({
      title: `Remove ${provider.name}?`,
      body:
        provider.kind === 'tts'
          ? 'Its saved key is deleted, and characters using its voices will need new ones.'
          : 'Its saved key and settings are deleted.',
      action: 'Remove',
      danger: true,
    });
    if (ok) removal.mutate(provider.id);
  };
  return { refresh, update, remove };
}
