import type { LINE_ACTIONS } from '@brainrot-lab/shared';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useEditorContext } from '../state/context';

export type LineAction = (typeof LINE_ACTIONS)[number];

export interface RewriteRequest {
  action: LineAction;
  instruction?: string;
}

/** Asks for a new version of one line. The result is only a suggestion until it is accepted. */
export function useLineRewrite(lineId: string) {
  const { projectId, autosave } = useEditorContext();
  const mutation = useMutation({
    mutationFn: async (request: RewriteRequest) => {
      // The server rewrites the saved script, so it has to have the latest one.
      await autosave.flush();
      return api.projects.rewriteLine(projectId, { lineId, ...request });
    },
  });
  return {
    ask: mutation.mutate,
    again: () => mutation.variables && mutation.mutate(mutation.variables),
    isPending: mutation.isPending,
    suggestion: mutation.data,
    error: mutation.error,
    dismiss: mutation.reset,
  };
}
export type LineRewrite = ReturnType<typeof useLineRewrite>;
