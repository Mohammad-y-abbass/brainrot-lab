import type { AppSettings } from '@brainrot-lab/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { queries } from '@/lib/queries';

const { queryKey } = queries.settings();

/** Settings apply as soon as they change. Saves run in order, and a failed one is rolled back. */
export function useSettings() {
  const client = useQueryClient();
  const query = useQuery(queries.settings());
  const mutation = useMutation({
    scope: { id: 'settings' },
    mutationFn: (patch: Partial<AppSettings>) => api.settings.update(patch),
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, (current) => current && { ...current, ...patch });
    },
    onError: (error) =>
      toast.error('That setting wasn’t saved', { description: errorMessage(error) }),
    onSettled: () => {
      if (client.isMutating({ mutationKey: ['settings'] }) <= 1) {
        return client.invalidateQueries({ queryKey });
      }
    },
    mutationKey: ['settings'],
  });
  return { ...query, settings: query.data, save: mutation.mutate };
}
