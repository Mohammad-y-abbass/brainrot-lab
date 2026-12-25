import type { Asset } from '@brainrot-lab/shared';
import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { discardSample } from './use-unsaved-sample';

interface SampleUpload {
  /** From 0 to 1, or null when nothing is uploading. */
  progress: number | null;
  error: string | null;
}

const IDLE: SampleUpload = { progress: null, error: null };

/** Uploads one voice sample. Its state changes at once, so there is no gap in which to save. */
export function useVoiceSample(onUploaded: (asset: Asset) => void) {
  const [state, setState] = useState(IDLE);
  const run = useRef(0);

  // Closing the form gives up an upload in progress.
  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );

  const add = async (file: File) => {
    run.current += 1;
    const mine = run.current;
    setState({ progress: 0, error: null });
    try {
      const sample = await api.assets.upload('voice-sample', file, (progress) => {
        if (mine === run.current) setState({ progress, error: null });
      });
      if (mine !== run.current) return discardSample(sample.id);
      setState(IDLE);
      onUploaded(sample);
    } catch (error) {
      if (mine === run.current) setState({ progress: null, error: errorMessage(error) });
    }
  };
  /** Forgets an upload in progress, for when the old sample is kept after all. */
  const cancel = () => {
    run.current += 1;
    setState(IDLE);
  };
  return { ...state, uploading: state.progress !== null, add, cancel };
}
