import type { AssetKind } from '@brainrot-lab/shared';

/** File types the server takes, for file pickers and for refusing others before uploading. */
export const ACCEPT: Record<AssetKind, string> = {
  background: '.mp4,.m4v,.mov,.webm,.mkv,video/mp4,video/quicktime,video/webm',
  // Phones convert their own photo formats to JPEG when only these are asked for.
  image: '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp',
  'voice-sample':
    '.mp3,.wav,.m4a,.ogg,.opus,.flac,audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/flac',
};

export function accepts(kind: AssetKind, file: File): boolean {
  const extension = /\.[^.]+$/.exec(file.name)?.[0].toLowerCase();
  return ACCEPT[kind].split(',').some((type) => type === extension);
}
