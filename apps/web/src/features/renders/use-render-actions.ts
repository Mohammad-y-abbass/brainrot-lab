import type { Render } from '@brainrot-lab/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { confirm } from '@/components/ui/confirm';
import { api, errorMessage } from '@/lib/api';
import { addStartedRender, applyServerEvent } from '@/lib/events';

export function useRenderActions() {
  const client = useQueryClient();

  const cancel = useMutation({
    mutationFn: api.renders.cancel,
    onSuccess: (render) => applyServerEvent(client, { type: 'render', render }),
    onError: (error) =>
      toast.error('Couldn’t cancel the render', { description: errorMessage(error) }),
  });
  const retry = useMutation({
    mutationFn: api.renders.retry,
    onSuccess: (render) => addStartedRender(client, render),
    onError: (error) =>
      toast.error('Couldn’t start the render', { description: errorMessage(error) }),
  });
  const removal = useMutation({
    mutationFn: api.renders.remove,
    onSuccess: (_, id) => applyServerEvent(client, { type: 'render-deleted', id }),
    onError: (error) =>
      toast.error('Couldn’t delete the video', { description: errorMessage(error) }),
  });

  const remove = async (render: Render): Promise<boolean> => {
    const ok = await confirm({
      title: render.status === 'completed' ? 'Delete this video?' : 'Remove this render?',
      body:
        render.status === 'completed'
          ? `The video file for “${render.projectTitle}” is removed for good. The project and its script stay.`
          : `This removes it from the list. “${render.projectTitle}” and its script stay.`,
      action: render.status === 'completed' ? 'Delete video' : 'Remove render',
      danger: true,
    });
    if (ok) removal.mutate(render.id);
    return ok;
  };
  return { cancel, retry, remove };
}
