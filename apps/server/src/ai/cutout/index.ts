import { AppError } from '../../lib/errors';
import type { CutoutEngine } from '../../services/media';
import type { CallOptions } from '../types';
import { runCooperatively } from './cooperative';
import { hasTransparentBackdrop, type Image, readImage, trim, writePng } from './image';
import { type PlainCutout, removePlainBackdrop } from './plain';

const MAX_SIDE = 2048;
const MAX_PREVIEW_SIDE = 512;

/** Less than this left over means the picture was only backdrop. */
const MIN_COVERAGE = 0.005;
/** More than this left over means the backdrop was not found. */
const MAX_COVERAGE = 0.95;
/** What a clean result needs. A character may cover the rest of the border. */
const MIN_BORDER_SHARE = 0.65;
const MAX_NOISE = 0.04;
/** Below this there is no backdrop to speak of, even when the user insists. */
const MIN_FORCED_BORDER_SHARE = 0.35;

export function createCutoutEngine(): CutoutEngine {
  return {
    async isTransparent(path) {
      return hasTransparentBackdrop(await readImage(path, MAX_PREVIEW_SIDE));
    },

    async removeBackground({ path, outPath, force }, options = {}) {
      const source = await readImage(path, MAX_SIDE, options);
      if (hasTransparentBackdrop(source)) return save(source, outPath, options);
      const cutout = await runCooperatively(removePlainBackdrop(source), options.signal);
      if (!hasPlainBackdrop(cutout, force)) throw notPlain();
      if (cutout.coverage < MIN_COVERAGE) throw nothingFound();
      await save(cutout.image, outPath, options);
    },
  };
}

function hasPlainBackdrop({ backdrop, coverage }: PlainCutout, force: boolean): boolean {
  if (coverage > MAX_COVERAGE) return false;
  if (force) return backdrop.borderShare >= MIN_FORCED_BORDER_SHARE;
  return backdrop.borderShare >= MIN_BORDER_SHARE && backdrop.noise <= MAX_NOISE;
}

async function save(image: Image, outPath: string, options: CallOptions): Promise<void> {
  const trimmed = await runCooperatively(trim(image), options.signal);
  if (!trimmed) throw nothingFound();
  await writePng(trimmed, outPath, options);
}

const nothingFound = () =>
  new AppError('bad_request', "There's no character to cut out in this picture.");

const notPlain = () =>
  new AppError(
    'bad_request',
    'The background is too busy to remove cleanly. Use a picture with a plain or transparent background.',
  );
