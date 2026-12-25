import { create } from 'zustand';

interface PlayerState {
  /** Which preview is playing or loading. One plays at a time across the app. */
  current: string | null;
  loading: boolean;
}
export const usePlayer = create<PlayerState>(() => ({ current: null, loading: false }));

let audio: HTMLAudioElement | undefined;
let objectUrl: string | undefined;
let request = 0;

function release(): void {
  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
  }
  audio = undefined;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = undefined;
}

export function stopAudio(): void {
  request += 1;
  release();
  usePlayer.setState({ current: null, loading: false });
}

/** Stops a preview only if it is the one playing. */
export function stopAudioOf(key: string): void {
  if (usePlayer.getState().current === key) stopAudio();
}

/**
 * Plays a URL, or a clip that still has to be made. Resolves with its length in seconds once it
 * starts, or null when something else was started first.
 */
export async function playAudio(
  key: string,
  source: string | (() => Promise<Blob>),
): Promise<number | null> {
  stopAudio();
  const mine = request;
  usePlayer.setState({ current: key, loading: true });
  try {
    let url: string;
    if (typeof source === 'string') url = source;
    else {
      const blob = await source();
      if (mine !== request) return null;
      objectUrl = URL.createObjectURL(blob);
      url = objectUrl;
    }
    const player = new Audio(url);
    audio = player;
    player.onended = stopAudio;
    await player.play();
    if (mine !== request) return null;
    usePlayer.setState({ loading: false });
    return Number.isFinite(player.duration) ? player.duration : null;
  } catch (error) {
    if (mine !== request) return null;
    stopAudio();
    throw error;
  }
}
