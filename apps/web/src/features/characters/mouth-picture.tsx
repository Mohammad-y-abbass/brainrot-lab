import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/feedback';
import { UploadButton } from '../library/upload';
import type { WorkPart } from './character-form';
import { usePicture } from './use-picture';

interface MouthPictureProps {
  value: string | null;
  savedUrl: string | null;
  onChange: (assetId: string | null) => void;
  onBusy: (part: WorkPart, busy: boolean) => void;
}

/** Second picture with an open mouth. It is cut out the same way as the first. */
export function MouthPicture({ value, savedUrl, onChange, onBusy }: MouthPictureProps) {
  const [url, setUrl] = useState(savedUrl);
  const picture = usePicture((asset) => {
    onChange(asset?.id ?? null);
    setUrl(asset?.url ?? null);
  });
  const { busy, cutting, uploading } = picture;
  useEffect(() => onBusy('mouth', busy), [busy, onBusy]);
  const label = cutting ? 'Removing the background' : 'Uploading the picture';
  const problem = picture.uploadError ?? picture.cutoutError;

  return (
    <fieldset>
      <legend className="font-semibold text-sm">Mouth-open picture</legend>
      <p className="text-ink-faint text-sm">
        Optional. Swapped in while they talk. Use the same size and pose.
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-3">
        {value && url && (
          <img src={url} alt="" className="size-16 rounded-lg bg-sunken object-contain p-1" />
        )}
        <UploadButton
          kind="image"
          multiple={false}
          onFiles={([file]) => file && void picture.add(file)}
        >
          {value ? 'Change picture' : 'Choose a picture'}
        </UploadButton>
        {(value || busy) && (
          <Button
            variant="ghost"
            onClick={() => {
              picture.cancel();
              onChange(null);
              setUrl(null);
            }}
          >
            Remove
          </Button>
        )}
      </div>
      {busy && (
        <div role="status" className="mt-3">
          <p className="mb-1.5 text-ink-soft text-sm">{label}</p>
          <ProgressBar value={cutting ? undefined : (uploading ?? 0)} label={label} />
        </div>
      )}
      {problem && (
        <p role="alert" className="mt-2 font-medium text-danger text-sm">
          {problem}
        </p>
      )}
    </fieldset>
  );
}
