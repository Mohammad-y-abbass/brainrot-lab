import type { Character, Project } from '@brainrot-lab/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api, errorMessage } from '@/lib/api';
import { stopAudio } from '@/lib/audio';
import { trackSave } from '@/lib/pending-saves';
import { queries } from '@/lib/queries';
import { createPlayback, currentWord, type Playback } from '../../stage/playback';
import { buildSegments } from '../../stage/timing';
import { Autosave } from './autosave';
import { EditorContext } from './context';
import { createEditorStore } from './store';

/** Keeps the stage on the line being worked on. A newly chosen line also plays once. */
function showOnStage(playback: Playback, lineId: string, isNew: boolean): void {
  const state = playback.getState();
  if (currentWord(state)?.segment.lineId === lineId) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (isNew && !still) playback.playLine(lineId);
  else if (isNew) playback.showLine(lineId);
  // First words typed into an empty line: show them, and keep following from there.
  else if (!state.playing) playback.showLine(lineId, 'end');
}

const NO_CHARACTERS: Character[] = [];

export function EditorProvider({ project, children }: { project: Project; children: ReactNode }) {
  const client = useQueryClient();
  const { data: characterList = NO_CHARACTERS, isSuccess: charactersLoaded } = useQuery(
    queries.characters(),
  );
  const characters = useMemo(
    () => new Map(characterList.map((character) => [character.id, character])),
    [characterList],
  );

  // Created once per mount. The page is keyed by project id, so another project gets its own.
  const [editor] = useState(() => {
    const store = createEditorStore(project);
    const autosave = new Autosave(
      store.getState().doc,
      (patch, options) => api.projects.update(project.id, patch, options),
      (saved) => client.setQueryData(queries.project(project.id).queryKey, saved),
    );
    const playback = createPlayback();
    playback.setSegments(buildSegments(project.lines, project.video.lineGap));
    return { projectId: project.id, store, autosave, playback };
  });

  useEffect(() => {
    const { store, autosave, playback, projectId } = editor;
    autosave.start();
    const unsubscribe = store.subscribe(({ doc, selectedId }, previous) => {
      const { lines, video } = doc;
      if (doc !== previous.doc) autosave.update(doc);
      if (lines !== previous.doc.lines || video.lineGap !== previous.doc.video.lineGap) {
        playback.setSegments(buildSegments(lines, video.lineGap));
      }
      if (selectedId) showOnStage(playback, selectedId, selectedId !== previous.selectedId);
    });
    const onHide = () => {
      if (document.visibilityState === 'hidden') void autosave.flush().catch(() => undefined);
    };
    const onPageHide = () => autosave.flushOnExit();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (autosave.losesWorkOnExit) event.preventDefault();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      playback.pause();
      stopAudio();
      if (autosave.dirty) {
        const save = autosave.flush();
        trackSave(projectId, save);
        void save.catch((error: unknown) =>
          toast.error('Your last changes were not saved', { description: errorMessage(error) }),
        );
      }
      autosave.stop();
      void client.invalidateQueries({ queryKey: queries.projects().queryKey });
    };
  }, [editor, client]);

  useEffect(() => {
    if (charactersLoaded) {
      editor.store.getState().setKnownCharacters(new Set(characters.keys()));
    }
  }, [editor, characters, charactersLoaded]);

  const value = useMemo(() => ({ ...editor, characters }), [editor, characters]);
  return <EditorContext value={value}>{children}</EditorContext>;
}
