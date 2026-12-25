import { MAX_LINES, type ScriptLine } from '@brainrot-lab/shared';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { useEditorContext } from '../state/context';

/**
 * Deletes at once and offers to put the line back. `focusNext` keeps keyboard users in the script
 * by moving on to a neighbour.
 */
export function useDeleteLine() {
  const { store } = useEditorContext();
  return useCallback(
    (line: ScriptLine, index: number, focusNext: boolean) => {
      const { removeLine, restoreLine } = store.getState();
      removeLine(line.id, { focus: focusNext });
      if (!line.text.trim()) return;
      toast('Line deleted', {
        id: 'line-deleted',
        action: {
          label: 'Undo',
          onClick: () => {
            if (restoreLine(line, index)) return;
            toast.error('There’s no room to put the line back', {
              description: `A video holds ${MAX_LINES} lines. Delete one first.`,
            });
          },
        },
      });
    },
    [store],
  );
}
