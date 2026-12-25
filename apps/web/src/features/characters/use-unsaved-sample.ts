import { useCallback, useEffect, useRef } from 'react';
import { ApiError, api } from '@/lib/api';

/** Someone's voice should not stay on the server unused. The server's own clean-up is the fallback. */
export function discardSample(id: string): void {
  void api.assets.remove(id).catch(() => undefined);
}

/**
 * Looks after the voice sample uploaded in a character form until the character is saved. It is
 * deleted when it is replaced, given up, or left behind by closing the form.
 */
export function useUnsavedSample() {
  const unsaved = useRef<string | null>(null);
  const saving = useRef(false);
  const closed = useRef(false);

  const set = useCallback((id: string | null) => {
    if (unsaved.current && unsaved.current !== id) discardSample(unsaved.current);
    unsaved.current = id;
  }, []);

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      // A save on its way decides what happens to the voice sample.
      if (!saving.current) set(null);
    };
  }, [set]);

  /** Wraps the request that saves the character. */
  const keepIfSaved = useCallback(
    async <T>(save: Promise<T>): Promise<T> => {
      saving.current = true;
      try {
        const result = await save;
        unsaved.current = null;
        return result;
      } catch (error) {
        // After a lost connection the character may well have been saved with it.
        if (error instanceof ApiError && error.code === 'network') unsaved.current = null;
        else if (closed.current) set(null);
        throw error;
      } finally {
        saving.current = false;
      }
    },
    [set],
  );
  return { set, keepIfSaved };
}
