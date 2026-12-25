import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { confirm } from '@/components/ui/confirm';
import { api, errorMessage } from '@/lib/api';
import { queries } from '@/lib/queries';

export function useProjectActions() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const refresh = () => client.invalidateQueries({ queryKey: queries.projects().queryKey });

  const duplicate = useMutation({
    mutationFn: async ({ id, before }: { id: string; before?: () => Promise<void> }) => {
      await before?.();
      return api.projects.duplicate(id);
    },
    onSuccess: async (copy) => {
      await refresh();
      toast.success(`Made “${copy.title}”`, {
        action: { label: 'Open', onClick: () => void navigate(`/projects/${copy.id}`) },
      });
    },
    onError: (error) =>
      toast.error('Couldn’t duplicate the project', { description: errorMessage(error) }),
  });

  const removal = useMutation({
    mutationFn: ({ id }: { id: string; leaveTo?: string }) => api.projects.remove(id),
    onSuccess: async (_, { leaveTo }) => {
      if (leaveTo) await navigate(leaveTo);
      await refresh();
      await client.invalidateQueries({ queryKey: queries.renders().queryKey });
    },
    onError: (error) =>
      toast.error('Couldn’t delete the project', { description: errorMessage(error) }),
  });

  const remove = async (project: { id: string; title: string; leaveTo?: string }) => {
    const ok = await confirm({
      title: 'Delete this project?',
      body: `“${project.title || 'Untitled'}” and its script are removed for good.`,
      action: 'Delete project',
      danger: true,
    });
    if (ok) removal.mutate(project);
  };
  return { duplicate, remove };
}
