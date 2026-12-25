import { Check, CloudAlert, LoaderCircle } from 'lucide-react';
import { useStore } from 'zustand';
import { Tip } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';
import { useEditorContext } from '../state/context';

export function SaveStatus() {
  const { autosave } = useEditorContext();
  const status = useStore(autosave.status);
  if (status.state === 'failed') {
    return (
      <Tip label={errorMessage(status.error)}>
        <button
          type="button"
          onClick={() => void autosave.flush().catch(() => undefined)}
          className="hit flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 font-semibold text-danger text-sm hover:bg-danger-soft"
        >
          <CloudAlert aria-hidden className="size-4" />
          <span role="alert">Not saved.</span> Retry
        </button>
      </Tip>
    );
  }
  const saved = status.state === 'saved';
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-ink-faint text-sm" role="status">
      {saved ? (
        <Check aria-hidden className="size-4" />
      ) : (
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
      )}
      <span className="max-md:sr-only">{saved ? 'Saved' : 'Saving'}</span>
    </span>
  );
}
