import type { VideoSettings } from '@brainrot-lab/shared';

/** Style panels edit plain settings, so the editor and the defaults page share them. */
export interface StylePanelProps {
  video: VideoSettings;
  /** `key` groups a run of small changes, such as dragging a slider, into one undo step. */
  onChange: (patch: Partial<VideoSettings>, key?: string) => void;
}
