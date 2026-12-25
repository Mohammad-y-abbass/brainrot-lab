import type { RenderQuality } from '@brainrot-lab/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { addStartedRender } from '@/lib/events';
import { queries } from '@/lib/queries';
import { useEditor, useEditorContext } from '../state/context';

export function useProjectRender() {
  const { projectId, autosave } = useEditorContext();
  const client = useQueryClient();
  const hasLines = useEditor((state) => state.doc.lines.some((line) => line.text.trim()));
  const { data: renders } = useQuery(queries.projectRenders(projectId));
  const start = useMutation({
    mutationFn: async (quality: RenderQuality) => {
      await autosave.flush();
      return api.projects.render(projectId, quality);
    },
    onSuccess: (render) => addStartedRender(client, render),
  });
  const latest = renders?.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  // Compares what was saved, so a change counts once it would really end up in a new video.
  const { data: savedAt } = useQuery({
    ...queries.project(projectId),
    enabled: false,
    select: (project) => project.updatedAt,
  });
  const outdated =
    latest?.status === 'completed' && savedAt !== undefined && savedAt > latest.createdAt;
  return { latest, outdated, start, hasLines };
}
export type ProjectRender = ReturnType<typeof useProjectRender>;
