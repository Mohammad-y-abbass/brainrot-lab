import type { Asset } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { RadioGroup } from 'radix-ui';
import { SwitchRow } from '@/components/ui/controls';
import { LoadError, Skeleton } from '@/components/ui/feedback';
import { formatDuration } from '@/lib/format';
import { queries } from '@/lib/queries';
import { UploadButton, UploadList } from '../library/upload';
import { useUploads } from '../library/use-uploads';
import type { StylePanelProps } from './types';

const AUTOMATIC = 'automatic';

export function BackgroundPanel({ video, onChange }: StylePanelProps) {
  const { data: backgrounds, error, refetch } = useQuery(queries.assets('background'));
  const uploads = useUploads((asset) => onChange({ backgroundId: asset.id }));
  if (error && !backgrounds) {
    return <LoadError what="backgrounds" error={error} onRetry={refetch} className="py-2" />;
  }
  return (
    <div className="flex flex-col gap-5">
      <UploadButton kind="background" onFiles={uploads.add}>
        Upload gameplay
      </UploadButton>
      <UploadList uploads={uploads} />
      {!backgrounds && <Skeleton className="h-40" />}
      {backgrounds?.length === 0 && (
        <p className="text-ink-soft">
          No gameplay yet. Add at least one clip to run behind your characters.
        </p>
      )}
      {backgrounds && backgrounds.length > 0 && (
        <RadioGroup.Root
          aria-label="Background"
          value={video.backgroundId ?? AUTOMATIC}
          onValueChange={(id) => onChange({ backgroundId: id === AUTOMATIC ? null : id })}
          className="grid grid-cols-3 gap-3"
        >
          <BackgroundOption value={AUTOMATIC} name="Automatic" />
          {backgrounds.map((asset) => (
            <BackgroundOption key={asset.id} value={asset.id} name={asset.name} asset={asset} />
          ))}
        </RadioGroup.Root>
      )}
      <SwitchRow
        label="Start at a random point"
        hint="Repeat videos look different."
        checked={video.randomBackgroundStart}
        onChange={(randomBackgroundStart) => onChange({ randomBackgroundStart })}
      />
    </div>
  );
}

function BackgroundOption({ value, name, asset }: { value: string; name: string; asset?: Asset }) {
  const still = asset?.posterUrl ?? (asset?.mime.startsWith('image/') ? asset.url : null);
  return (
    <RadioGroup.Item value={value} className="group min-w-0 rounded-lg text-left">
      <span className="relative block aspect-[4/5] overflow-hidden rounded-lg bg-sunken group-data-[state=checked]:outline-3 group-data-[state=checked]:outline-ink group-data-[state=checked]:outline-offset-2">
        {still && <img src={still} alt="" loading="lazy" className="size-full object-cover" />}
        {!asset && (
          <span className="grid size-full place-items-center p-2 text-center text-ink-faint text-sm">
            Newest clip
          </span>
        )}
        {asset?.duration && (
          <span className="absolute right-1.5 bottom-1.5 rounded bg-black/70 px-1 text-white text-xs tabular-nums">
            {formatDuration(asset.duration)}
          </span>
        )}
      </span>
      <span className="mt-1.5 block truncate text-ink-soft text-sm group-data-[state=checked]:font-semibold group-data-[state=checked]:text-ink">
        {name}
      </span>
    </RadioGroup.Item>
  );
}
