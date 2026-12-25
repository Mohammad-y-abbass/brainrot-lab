import type { Brief } from '@brainrot-lab/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { plural } from '@/lib/format';
import { holdPage } from '@/lib/leave-guard';
import { queries } from '@/lib/queries';
import type { EditorLocationState } from '../editor/editor-page';

export const MAX_BATCH = 20;

export interface StartDraft {
  brief: Brief;
  cast: string[];
  batch: boolean;
  /** Render batch videos without asking again. */
  render: boolean;
}

/** The ways out of the idea box: one video, a blank conversation, or many scripts at once. */
export function useStart({ brief, cast, render }: StartDraft) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const ideas = brief.idea
    .split('\n')
    .map((idea) => idea.trim())
    .filter(Boolean);
  const tooShort = ideas.some((idea) => idea.length < 3);

  const open = (projectId: string, state?: EditorLocationState) => {
    void client.invalidateQueries({ queryKey: queries.projects().queryKey });
    return navigate(`/projects/${projectId}`, { state });
  };
  const writeOne = useMutation({
    mutationFn: () => api.projects.create({ brief, cast }),
    onSuccess: (project) => open(project.id, { write: true }),
  });
  const writeSelf = useMutation({
    mutationFn: () => api.projects.create({ brief, cast }),
    onSuccess: (project) => open(project.id),
  });
  const writeMany = useMutation({
    mutationFn: () => {
      // The source text belongs to one video, and its field is hidden here.
      const { tone, duration, language } = brief;
      return holdPage(api.batch({ ideas, brief: { tone, duration, language }, cast, render }));
    },
    onSuccess: ({ items }) => {
      // On the home page the full list says this already.
      if (window.location.pathname === '/') return;
      const done = items.filter((item) => item.projectId).length;
      toast(`${done} of ${plural(items.length, 'script')} written`, {
        action: { label: 'See projects', onClick: () => void navigate('/') },
      });
    },
    onError: (error) => {
      if (window.location.pathname === '/') return;
      toast.error('Your scripts weren’t written', { description: errorMessage(error) });
    },
    onSettled: () => client.invalidateQueries({ queryKey: queries.projects().queryKey }),
  });
  return { ideas, tooShort, writeOne, writeSelf, writeMany };
}
