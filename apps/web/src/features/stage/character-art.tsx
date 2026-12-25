import type { Character } from '@brainrot-lab/shared';
import { cn } from '@/lib/cn';
import { Figure } from './figure';
import { useFigureImages } from './trim-image';

interface CharacterArtProps {
  character: Pick<Character, 'imageUrl' | 'talkingImageUrl'>;
  mouthOpen?: boolean;
  className?: string;
}

/** A character cut out and standing on its feet, or the stand-in figure when it has no picture. */
export function CharacterArt({ character, mouthOpen = false, className }: CharacterArtProps) {
  const { imageUrl, talkingImageUrl } = character;
  const images = useFigureImages(imageUrl, talkingImageUrl);
  if (!imageUrl) {
    return <Figure className={cn('h-full max-w-full', className)} />;
  }
  if (!images) return null;
  return (
    <img
      src={(mouthOpen && images.talking) || images.idle}
      alt=""
      className={cn('max-h-full max-w-full object-contain object-bottom', className)}
    />
  );
}
