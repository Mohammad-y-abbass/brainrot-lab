import type { Asset } from '@brainrot-lab/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '@/components/ui/button';
import { confirm } from '@/components/ui/confirm';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState, LoadError, Skeleton } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { Menu, MenuItem } from '@/components/ui/menu';
import { api, errorMessage } from '@/lib/api';
import { refreshSetup } from '@/lib/events';
import { formatBytes, formatDuration } from '@/lib/format';
import { queries } from '@/lib/queries';
import { DropZone, UploadButton, UploadList } from './upload';
import { FILE_TYPES, useUploads } from './use-uploads';

export function BackgroundSection() {
  const { data: assets, error, refetch } = useQuery(queries.assets('background'));
  const uploads = useUploads();
  const [viewing, setViewing] = useState<Asset | null>(null);
  const [renaming, setRenaming] = useState<Asset | null>(null);
  const uploadButton = (
    <UploadButton kind="background" variant="primary" onFiles={uploads.add}>
      Upload gameplay
    </UploadButton>
  );

  if (error && !assets) return <LoadError what="your gameplay" error={error} onRetry={refetch} />;
  return (
    <DropZone onFiles={uploads.add}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-soft">
          Gameplay or any footage to run behind your characters. {FILE_TYPES}
        </p>
        {assets?.length !== 0 && uploadButton}
      </div>
      <div className="mb-6 max-w-xl empty:hidden">
        <UploadList uploads={uploads} />
      </div>
      {!assets && <Skeleton className="h-56" />}
      {assets?.length === 0 && (
        <EmptyState title="Add your gameplay" action={uploadButton}>
          Drop your footage here, as many files as you like. It runs behind your characters in every
          video you use it in.
        </EmptyState>
      )}
      {assets && assets.length > 0 && (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7">
          {assets.map((asset) => (
            <AssetTile
              key={asset.id}
              asset={asset}
              menu={<AssetMenu asset={asset} onRename={() => setRenaming(asset)} />}
              onView={() => setViewing(asset)}
            />
          ))}
        </ul>
      )}
      <AssetViewer asset={viewing} onClose={() => setViewing(null)} />
      <RenameDialog asset={renaming} onClose={() => setRenaming(null)} />
    </DropZone>
  );
}

interface AssetItemProps {
  asset: Asset;
  menu: ReactNode;
}

function AssetTile({ asset, menu, onView }: AssetItemProps & { onView: () => void }) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        aria-label={`Preview ${asset.name}`}
        onClick={onView}
        className="relative block aspect-[4/5] w-full overflow-hidden rounded-2xl bg-sunken"
      >
        {asset.posterUrl && (
          <img src={asset.posterUrl} alt="" loading="lazy" className="size-full object-cover" />
        )}
        {asset.duration && (
          <span className="absolute bottom-2 left-2 rounded-md bg-black/80 px-2 py-0.5 font-medium text-xs tabular-nums">
            {formatDuration(asset.duration)}
          </span>
        )}
      </button>
      <div className="mt-1 flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{asset.name}</p>
          <p className="truncate text-ink-faint text-sm">{assetDetail(asset)}</p>
        </div>
        {menu}
      </div>
    </li>
  );
}

function assetDetail(asset: Asset): string {
  const size = asset.width && asset.height ? `${asset.width} × ${asset.height}` : null;
  return [size, formatBytes(asset.size)].filter(Boolean).join(', ');
}

function AssetMenu({ asset, onRename }: { asset: Asset; onRename: () => void }) {
  const client = useQueryClient();
  const removal = useMutation({
    mutationFn: api.assets.remove,
    onSuccess: () => {
      refreshSetup(client);
      return client.invalidateQueries({ queryKey: queries.assets(asset.kind).queryKey });
    },
    onError: (error) =>
      toast.error(`Couldn’t delete ${asset.name}`, { description: errorMessage(error) }),
  });
  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${asset.name}?`,
      body: 'Projects that use it will fall back to the default.',
      action: 'Delete file',
      danger: true,
    });
    if (ok) removal.mutate(asset.id);
  };
  return (
    <Menu
      trigger={
        <IconButton label={`Actions for ${asset.name}`}>
          <Ellipsis aria-hidden />
        </IconButton>
      }
    >
      <MenuItem icon={<Pencil aria-hidden />} onSelect={onRename}>
        Rename
      </MenuItem>
      <MenuItem icon={<Trash2 aria-hidden />} danger onSelect={remove}>
        Delete
      </MenuItem>
    </Menu>
  );
}

function AssetViewer({ asset, onClose }: { asset: Asset | null; onClose: () => void }) {
  if (!asset) return null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={asset.name} size="lg">
      <video
        controls
        autoPlay
        muted
        loop
        playsInline
        src={asset.url}
        poster={asset.posterUrl ?? undefined}
        className="mx-auto max-h-[66dvh] rounded-xl bg-black"
      />
    </Dialog>
  );
}

function RenameDialog({ asset, onClose }: { asset: Asset | null; onClose: () => void }) {
  const client = useQueryClient();
  const [name, setName] = useState<string | null>(null);
  const value = name ?? asset?.name ?? '';
  const close = () => {
    setName(null);
    rename.reset();
    onClose();
  };
  const rename = useMutation({
    mutationFn: ({ id }: Asset) => api.assets.rename(id, value.trim()),
    onSuccess: async (_, { kind }) => {
      await client.invalidateQueries({ queryKey: queries.assets(kind).queryKey });
      close();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (asset && value.trim()) rename.mutate(asset);
  };
  return (
    <Dialog
      open={asset !== null}
      onOpenChange={(open) => !open && close()}
      title="Rename"
      size="sm"
      footer={
        <Button
          variant="primary"
          type="submit"
          form="rename-form"
          loading={rename.isPending}
          disabled={!value.trim()}
        >
          Save name
        </Button>
      }
    >
      <form id="rename-form" onSubmit={submit}>
        <Field label="Name" error={rename.error ? errorMessage(rename.error) : undefined}>
          <Input value={value} maxLength={120} onChange={(event) => setName(event.target.value)} />
        </Field>
      </form>
    </Dialog>
  );
}
