import { stopAudio } from '@/lib/audio';
import type { Playback } from './playback';

/** Plays or pauses the stage. A line that is being spoken goes quiet either way. */
export function togglePlayback(playback: Playback): void {
  stopAudio();
  if (playback.getState().playing) playback.pause();
  else playback.play();
}
