import type { ContinueScriptBody } from '@brainrot-lab/shared';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useEditorContext } from '../state/context';

/** Asks for the next lines. They are shown first and join the script only when accepted. */
export function useContinueScript() {
  const { projectId, autosave, store } = useEditorContext();
  const mutation = useMutation({
    mutationFn: async (request: ContinueScriptBody) => {
      await autosave.flush();
      return api.projects.continueScript(projectId, request);
    },
  });
  return {
    ask: mutation.mutate,
    again: () => mutation.variables && mutation.mutate(mutation.variables),
    isPending: mutation.isPending,
    suggestion: mutation.data,
    error: mutation.error,
    dismiss: mutation.reset,
    accept: () => {
      if (mutation.data) store.getState().insertLines(mutation.data, null);
      mutation.reset();
    },
  };
}
export type ScriptContinuer = ReturnType<typeof useContinueScript>;
