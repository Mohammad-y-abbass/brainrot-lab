import type { Brief, GenerateScriptResult, ScriptLine } from '@brainrot-lab/shared';
import type { QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { create } from 'zustand';
import { api, errorMessage } from '@/lib/api';
import { holdPage } from '@/lib/leave-guard';
import { pendingSave, trackSave } from '@/lib/pending-saves';
import { queries } from '@/lib/queries';

export interface ScriptRequest {
  brief: Brief;
  cast: string[];
}

export interface ScriptJob {
  request: ScriptRequest;
  /** Null while the model is writing. */
  error: unknown;
}

/** Scripts being written, by project id. They carry on when their editor closes. */
export const useScriptJobs = create<Record<string, ScriptJob | undefined>>(() => ({}));

type Receiver = (script: GenerateScriptResult, request: ScriptRequest) => void;
const editors = new Map<string, Receiver>();
const aborts = new Map<string, AbortController>();

/** Registers the open editor of a project, which takes finished scripts into its undo history. */
export function receiveScripts(projectId: string, receiver: Receiver): () => void {
  editors.set(projectId, receiver);
  return () => {
    if (editors.get(projectId) === receiver) editors.delete(projectId);
  };
}

export function isWriting(projectId: string): boolean {
  return aborts.has(projectId);
}

export function dismissScript(projectId: string): void {
  aborts.get(projectId)?.abort();
  aborts.delete(projectId);
  useScriptJobs.setState({ [projectId]: undefined });
}

const words = (lines: readonly ScriptLine[]) =>
  lines.map((line) => `${line.id} ${line.characterId} ${line.text}`).join('\n');

export interface ScriptTarget {
  client: QueryClient;
  projectId: string;
  /** The script being replaced. A closed project is only changed if it still has these lines. */
  before: readonly ScriptLine[];
  openProject: () => void;
}

/** Writes a script for a project. A second request while one is running is ignored. */
export async function writeScript(target: ScriptTarget, request: ScriptRequest): Promise<void> {
  const { projectId } = target;
  if (isWriting(projectId)) return;
  const abort = new AbortController();
  aborts.set(projectId, abort);
  useScriptJobs.setState({ [projectId]: { request, error: null } });
  try {
    const script = await holdPage(api.generateScript(request, abort.signal));
    if (abort.signal.aborted) return;
    const receive = editors.get(projectId);
    if (receive) receive(script, request);
    else {
      const save = saveToClosedProject(target, script, request);
      // Opening the project now waits for this, instead of showing it still empty.
      trackSave(projectId, save);
      await holdPage(save);
    }
    aborts.delete(projectId);
    useScriptJobs.setState({ [projectId]: undefined });
  } catch (error) {
    if (abort.signal.aborted) return;
    aborts.delete(projectId);
    useScriptJobs.setState({ [projectId]: { request, error } });
    if (!editors.has(projectId)) {
      toast.error('A script wasn’t written', {
        description: errorMessage(error),
        action: { label: 'Open', onClick: target.openProject },
      });
    }
  }
}

async function saveToClosedProject(
  { client, projectId, before, openProject }: ScriptTarget,
  script: GenerateScriptResult,
  request: ScriptRequest,
): Promise<void> {
  const { queryKey } = queries.project(projectId);
  await pendingSave(projectId);
  const project = await api.projects.get(projectId);
  const action = { label: 'Open', onClick: openProject };
  if (words(project.lines) !== words(before)) {
    toast(`“${project.title}” kept your own lines`, {
      description: 'It changed while the AI was writing, so the new script wasn’t used.',
      action,
    });
    return;
  }
  const saved = await api.projects.update(projectId, scriptPatch(script, request, project.title));
  client.setQueryData(queryKey, saved);
  // The project may have been opened during the save, with what it held before.
  editors.get(projectId)?.(script, request);
  void client.invalidateQueries({ queryKey });
  void client.invalidateQueries({ queryKey: queries.projects().queryKey });
  toast.success(`The script for “${saved.title}” is ready`, { action });
}

const UNTITLED = 'Untitled video';

/** The script names a project that nobody has named yet. */
export function scriptPatch(
  script: GenerateScriptResult,
  { brief }: ScriptRequest,
  currentTitle: string,
) {
  const title = ['', UNTITLED].includes(currentTitle.trim()) ? script.title : currentTitle;
  return { brief, title, cast: script.cast, lines: script.lines };
}
