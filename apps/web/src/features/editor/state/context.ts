import type { Character } from '@brainrot-lab/shared';
import { createContext, use } from 'react';
import { useStore } from 'zustand';
import type { Playback } from '../../stage/playback';
import type { Autosave } from './autosave';
import type { EditorState, EditorStore } from './store';

interface EditorContextValue {
  projectId: string;
  store: EditorStore;
  autosave: Autosave;
  playback: Playback;
  characters: ReadonlyMap<string, Character>;
}
export const EditorContext = createContext<EditorContextValue | null>(null);

export function useEditorContext(): EditorContextValue {
  const value = use(EditorContext);
  if (!value) throw new Error('useEditorContext needs an EditorProvider above it');
  return value;
}

export function useEditor<T>(selector: (state: EditorState) => T): T {
  return useStore(useEditorContext().store, selector);
}
