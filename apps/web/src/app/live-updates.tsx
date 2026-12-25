import type { ServerEvent } from '@brainrot-lab/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { connectEvents } from '@/lib/events';
import { useEvent } from '@/lib/hooks';

/** Holds the event stream open and announces finished renders wherever the person is. */
export function LiveUpdates() {
  const client = useQueryClient();
  const navigate = useNavigate();

  const announce = useEvent((event: ServerEvent) => {
    if (event.type !== 'render') return;
    const { id, status, projectId, projectTitle } = event.render;
    if (window.location.pathname === `/projects/${projectId}`) return;
    const action = { label: 'Open', onClick: () => void navigate(`/projects/${projectId}`) };
    if (status === 'completed') toast.success(`“${projectTitle}” is ready`, { id, action });
    if (status === 'failed') toast.error(`“${projectTitle}” didn’t render`, { id, action });
  });
  useEffect(() => connectEvents(client, announce), [client, announce]);

  return null;
}
