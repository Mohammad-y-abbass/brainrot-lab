import type { Asset } from '@brainrot-lab/shared';
import { Camera, ImageUp } from 'lucide-react';
import { type DragEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice, ProgressBar } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import { ACCEPT } from '../library/kinds';
import { CharacterArt } from '../stage/character-art';
import { CutoutChoice } from './cutout-choice';
import type { Picture } from './use-picture';

interface PictureFieldProps {
  picture: Picture;
  imageUrl: string | null;
  onChoose: (asset: Asset) => void;
  chosenId: string | null;
  /** Set when saving was tried without a picture. */
  error?: string;
}

/** A small stage: drop a picture on it and the character stands there. */
export function PictureField({ picture, imageUrl, onChoose, chosenId, error }: PictureFieldProps) {
  const [over, setOver] = useState(false);
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const { uploading, cutting, uploadError } = picture;
  const take = (file: File | undefined) => {
    if (file) void picture.add(file);
  };
  const takeFrom = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    // Cleared, because choosing the same file again would otherwise not count as a change.
    input.value = '';
    take(file);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files[0]);
  };

  return (
    <div>
      <section
        aria-label="Picture. Files can be dropped here"
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          'relative flex h-64 items-end justify-center overflow-hidden rounded-2xl sm:h-80',
          imageUrl ? 'bg-sunken' : 'border-2 border-line-strong/60 border-dashed bg-canvas',
          (over || error) && 'border-2 border-ink border-solid',
        )}
      >
        {imageUrl ? (
          <>
            <div className="flex h-[92%] max-w-[88%] items-end">
              <CharacterArt character={{ imageUrl, talkingImageUrl: null }} />
            </div>
            <Button
              size="sm"
              onClick={() => gallery.current?.click()}
              className="absolute top-3 right-3"
            >
              <ImageUp aria-hidden /> Change picture
            </Button>
          </>
        ) : (
          <div className="flex flex-col items-center self-center px-4 text-center">
            <p className="font-display text-xl">Add their picture</p>
            <p className="mt-1 mb-4 max-w-64 text-ink-soft">
              Best with a plain or transparent background. We take a plain one out for you.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => gallery.current?.click()}>
                <ImageUp aria-hidden /> Choose a picture
              </Button>
              <Button className="hidden touch:inline-flex" onClick={() => camera.current?.click()}>
                <Camera aria-hidden /> Take a photo
              </Button>
            </div>
          </div>
        )}
        {(uploading !== null || cutting) && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface/90 px-8 text-center"
          >
            <p className="font-display text-lg">
              {cutting ? 'Removing the background' : 'Uploading the picture'}
            </p>
            <ProgressBar
              value={cutting ? undefined : (uploading ?? 0)}
              label={cutting ? 'Removing the background' : 'Uploading the picture'}
              className="w-full max-w-60"
            />
          </div>
        )}
      </section>
      <input
        ref={gallery}
        type="file"
        hidden
        accept={ACCEPT.image}
        aria-label="Picture file"
        onChange={(event) => takeFrom(event.target)}
      />
      <input
        ref={camera}
        type="file"
        hidden
        accept="image/*"
        capture="environment"
        aria-label="Photo from camera"
        onChange={(event) => takeFrom(event.target)}
      />
      {(error || uploadError) && (
        <p role="alert" className="mt-2 font-medium text-danger text-sm">
          {uploadError ?? error}
        </p>
      )}
      {picture.cutoutError && (
        <Notice tone="danger" className="mt-3">
          {picture.cutoutError} The original picture is used for now.
          <Button size="sm" className="mt-2.5 flex" onClick={picture.forceCut}>
            Try to remove it anyway
          </Button>
        </Notice>
      )}
      {picture.original?.transparent === false && !picture.busy && (
        <CutoutChoice picture={picture} chosenId={chosenId} onChoose={onChoose} />
      )}
    </div>
  );
}
