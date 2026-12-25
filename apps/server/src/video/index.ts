import type { MediaEngine } from '../services/media';
import { detectFfmpeg, makePoster, probe } from './ffmpeg';
import { renderScene } from './render';
import { prepareVoiceSample } from './voiceSample';

export const mediaEngine: MediaEngine = {
  probe,
  makePoster,
  prepareVoiceSample,
  renderScene,
  detect: detectFfmpeg,
};
