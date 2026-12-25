import type { Asset } from '@brainrot-lab/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { refreshSetup } from '@/lib/events';
import { useEvent } from '@/lib/hooks';
import { queries } from '@/lib/queries';
import { accepts } from './kinds';

export const FILE_TYPES = 'MP4, MOV, WebM or MKV.';

export interface UploadItem {
  key: string;
  file: File;
  /** 0 to 1. */
  progress: number;
  error: string | null;
}

let nextKey = 0;

/** Uploads gameplay files one after another and keeps failed ones around to retry. */
export function useUploads(onUploaded?: (asset: Asset) => void) {
  const client = useQueryClient();
  const [items, setItems] = useState<UploadItem[]>([]);
  const uploaded = useEvent((asset: Asset) => onUploaded?.(asset));

  const patch = useCallback((key: string, change: Partial<UploadItem>) => {
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }, []);
  const dismiss = useCallback((key: string) => {
    setItems((list) => list.filter((item) => item.key !== key));
  }, []);

  const start = useCallback(
    async ({ key, file }: UploadItem) => {
      patch(key, { error: null, progress: 0 });
      try {
        const asset = await api.assets.upload('background', file, (progress) =>
          patch(key, { progress }),
        );
        dismiss(key);
        refreshSetup(client);
        await client.invalidateQueries({ queryKey: queries.assets('background').queryKey });
        uploaded(asset);
      } catch (error) {
        patch(key, { error: errorMessage(error) });
      }
    },
    [client, patch, dismiss, uploaded],
  );

  const add = useCallback(
    async (files: Iterable<File>) => {
      const added = Array.from(files, (file): UploadItem => {
        nextKey += 1;
        const error = accepts('background', file)
          ? null
          : `This file type can’t be used. Choose ${FILE_TYPES}`;
        return { key: `upload-${nextKey}`, file, progress: 0, error };
      });
      setItems((list) => [...list, ...added]);
      for (const item of added) if (!item.error) await start(item);
    },
    [start],
  );

  return { items, add, retry: start, dismiss };
}
export type Uploads = ReturnType<typeof useUploads>;
