import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useEditorContext } from '../state/context';
import {
  dismissScript,
  receiveScripts,
  type ScriptRequest,
  scriptPatch,
  useScriptJobs,
  writeScript,
} from './script-jobs';

/** Writes a whole script from a brief into this project, even if the editor closes meanwhile. */
export function useScriptWriter() {
  const { projectId, store } = useEditorContext();
  const client = useQueryClient();
  const navigate = useNavigate();
  const job = useScriptJobs((jobs) => jobs[projectId]);

  useEffect(
    () =>
      receiveScripts(projectId, (script, request) => {
        const { doc, replaceScript } = store.getState();
        replaceScript(scriptPatch(script, request, doc.title));
      }),
    [projectId, store],
  );

  const write = useCallback(
    (request: ScriptRequest) => {
      const before = store.getState().doc.lines;
      const openProject = () => void navigate(`/projects/${projectId}`);
      void writeScript({ client, projectId, before, openProject }, request);
    },
    [client, navigate, projectId, store],
  );
  return {
    write,
    writing: job !== undefined && job.error === null,
    /** The cast being written for, for the waiting state. */
    writingFor: job?.request.cast ?? [],
    error: job?.error ?? null,
    retry: () => job && write(job.request),
    /** Stops the model, or puts away the error. */
    dismiss: () => dismissScript(projectId),
  };
}
export type ScriptWriter = ReturnType<typeof useScriptWriter>;
