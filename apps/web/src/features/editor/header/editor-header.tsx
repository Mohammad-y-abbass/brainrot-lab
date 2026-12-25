import { ArrowLeft, Redo2, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { IconButton, Tip } from '@/components/ui/button';
import { MOD } from '@/lib/platform';
import { useEditor, useEditorContext } from '../state/context';
import { SaveStatus } from './save-status';
import { TitleField } from './title-field';

export function EditorHeader({ children }: { children: ReactNode }) {
  const { store } = useEditorContext();
  const canUndo = useEditor((state) => state.past.length > 0);
  const canRedo = useEditor((state) => state.future.length > 0);
  const { undo, redo } = store.getState();
  return (
    <header className="flex h-14 shrink-0 items-center gap-1 bg-canvas px-2 sm:gap-1.5 sm:px-4">
      <Tip label="All projects">
        <Link
          to="/"
          aria-label="All projects"
          className="grid size-10 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-sunken hover:text-ink touch:size-11"
        >
          <ArrowLeft aria-hidden className="size-5" />
        </Link>
      </Tip>
      <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-3">
        <h1 className="sr-only">Edit video</h1>
        <TitleField />
        <SaveStatus />
      </div>
      <IconButton label="Undo" shortcut={`${MOD} Z`} disabled={!canUndo} onClick={undo}>
        <Undo2 aria-hidden />
      </IconButton>
      <IconButton
        label="Redo"
        shortcut={`${MOD} Shift Z`}
        disabled={!canRedo}
        onClick={redo}
        className="max-sm:hidden"
      >
        <Redo2 aria-hidden />
      </IconButton>
      {children}
    </header>
  );
}
