import { useEffect } from 'react';
import { togglePlayback } from '../stage/toggle-playback';
import { useEditorContext } from './state/context';

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('input, textarea, select, button, a, [role="slider"], [role="menu"]') !== null
  );
}

/** Fields outside the script, like the message box, undo their own typing until they are empty. */
function undoesItself(target: EventTarget | null): boolean {
  return (
    (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) &&
    target.dataset.history !== 'script' &&
    target.value !== ''
  );
}

/** Shortcuts for the whole editor. They rest while a dialog is open. */
export function useShortcuts(): void {
  const { store, playback, autosave } = useEditorContext();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      const { undo, redo, selectedId, duplicateLine } = store.getState();
      const key = event.key.toLowerCase();
      const run = (action: () => void) => {
        event.preventDefault();
        action();
      };
      if (event.metaKey || event.ctrlKey) {
        if ((key === 'z' || key === 'y') && undoesItself(event.target)) return;
        if (key === 'z') run(event.shiftKey ? redo : undo);
        else if (key === 'y') run(redo);
        else if (key === 'd' && selectedId) run(() => duplicateLine(selectedId));
        else if (key === 's') run(() => void autosave.flush().catch(() => undefined));
      } else if (key === ' ' && !isTyping(event.target)) {
        run(() => togglePlayback(playback));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store, playback, autosave]);
}
