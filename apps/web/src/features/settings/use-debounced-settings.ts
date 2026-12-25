import type { AppSettings } from '@brainrot-lab/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useSettings } from './use-settings';

const DELAY_MS = 500;

/** Local copy of one setting that saves shortly after the last change, and when leaving. */
export function useDebouncedSettings<T>(
  initial: T,
  toPatch: (value: T) => Partial<AppSettings>,
): [T, (update: (current: T) => T) => void] {
  const { save } = useSettings();
  const [value, setValue] = useState(initial);
  const latest = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const patchOf = useRef(toPatch);

  const flush = useCallback(() => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    save(patchOf.current(latest.current));
  }, [save]);
  useEffect(() => {
    // The page is going away, so this has to outlive it.
    const onPageHide = () => {
      if (timer.current === undefined) return;
      clearTimeout(timer.current);
      timer.current = undefined;
      const patch = patchOf.current(latest.current);
      void api.settings.update(patch, { keepalive: true }).catch(() => undefined);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      flush();
    };
  }, [flush]);

  const change = useCallback(
    (update: (current: T) => T) => {
      latest.current = update(latest.current);
      setValue(latest.current);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, DELAY_MS);
    },
    [flush],
  );
  return [value, change];
}
