import type { Asset } from '@brainrot-lab/shared';
import { useRef, useState } from 'react';
import { api, errorMessage } from '@/lib/api';

interface PictureState {
  original: Asset | null;
  cutout: Asset | null;
  /** Upload progress from 0 to 1, or null when nothing is uploading. */
  uploading: number | null;
  cutting: boolean;
  uploadError: string | null;
  cutoutError: string | null;
}

const IDLE: PictureState = {
  original: null,
  cutout: null,
  uploading: null,
  cutting: false,
  uploadError: null,
  cutoutError: null,
};

/** Uploads a picture and removes its background unless it is already see-through. */
export function usePicture(onChange: (asset: Asset | null) => void) {
  const [state, setState] = useState(IDLE);
  // Choosing another picture makes the answers for the previous one worthless.
  const run = useRef(0);

  const cut = async (original: Asset, force = false) => {
    run.current += 1;
    const mine = run.current;
    setState((current) => ({ ...current, original, cutting: true, cutoutError: null }));
    try {
      const cutout = await api.assets.removeBackground(original.id, force);
      if (mine !== run.current) return;
      setState((current) => ({ ...current, cutout, cutting: false }));
      onChange(cutout);
    } catch (error) {
      if (mine !== run.current) return;
      setState((current) => ({ ...current, cutting: false, cutoutError: errorMessage(error) }));
    }
  };

  const add = async (file: File) => {
    run.current += 1;
    const mine = run.current;
    setState({ ...IDLE, uploading: 0 });
    try {
      const original = await api.assets.upload('image', file, (uploading) => {
        if (mine === run.current) setState((current) => ({ ...current, uploading }));
      });
      if (mine !== run.current) return;
      onChange(original);
      setState({ ...IDLE, original });
      if (original.transparent === false) await cut(original);
    } catch (error) {
      if (mine === run.current) setState({ ...IDLE, uploadError: errorMessage(error) });
    }
  };

  /** Gives up whatever is running and forgets the picture. */
  const cancel = () => {
    run.current += 1;
    setState(IDLE);
  };

  return {
    ...state,
    busy: state.uploading !== null || state.cutting,
    add,
    cancel,
    /** Tries even though the background looks too busy. */
    forceCut: () => state.original && void cut(state.original, true),
  };
}
export type Picture = ReturnType<typeof usePicture>;
