import fs from 'node:fs';
import { readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Asset, AssetKind } from '@brainrot-lab/shared';
import type { Collection } from '../db/collection';
import { AppError, notFound } from '../lib/errors';
import { newId, now } from '../lib/id';
import type { EventBus } from './events';
import type { CutoutEngine, MediaEngine } from './media';

export interface AssetRecord extends Omit<Asset, 'url' | 'posterUrl'> {
  /** File names inside the assets folder. */
  file: string;
  poster: string | null;
}

type Medium = 'video' | 'audio' | 'image';

/** SVG is left out on purpose: it can carry scripts. */
const FORMATS: Record<Medium, Record<string, string>> = {
  video: {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
  },
  audio: {
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.opus': 'audio/ogg',
    '.m4a': 'audio/mp4',
    '.flac': 'audio/flac',
  },
  image: {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
  },
};

const RULES: Record<AssetKind, { medium: Medium; maxBytes: number }> = {
  background: { medium: 'video', maxBytes: 2 * 1024 ** 3 },
  'voice-sample': { medium: 'audio', maxBytes: 50 * 1024 ** 2 },
  image: { medium: 'image', maxBytes: 20 * 1024 ** 2 },
};

const MIN_SAMPLE_SECONDS = 10;

export const MAX_UPLOAD_BYTES = Math.max(...Object.values(RULES).map((rule) => rule.maxBytes));

interface ImportInput {
  id: string;
  kind: AssetKind;
  name: string;
  extension: string;
}

export class AssetService {
  private cutoutQueue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly records: Collection<AssetRecord>,
    readonly dir: string,
    private readonly media: MediaEngine,
    private readonly cutout: CutoutEngine,
    private readonly events: EventBus,
  ) {
    fs.mkdirSync(dir, { recursive: true });
  }

  list(kind?: AssetKind): Asset[] {
    return this.records
      .list()
      .filter((asset) => !kind || asset.kind === kind)
      .map(toPublic);
  }

  get(id: string): AssetRecord {
    const record = this.records.get(id);
    if (!record) throw notFound('File');
    return record;
  }

  find(id: string | null): AssetRecord | null {
    return (id && this.records.get(id)) || null;
  }

  newest(kind: AssetKind): AssetRecord | null {
    return this.records.list().find((asset) => asset.kind === kind) ?? null;
  }

  pathOf(record: AssetRecord): string {
    return path.join(this.dir, record.file);
  }

  async upload(kind: AssetKind, filename: string, name: string, body: Readable): Promise<Asset> {
    const extension = path.extname(filename).toLowerCase();
    const rule = RULES[kind];
    const allowed = Object.keys(FORMATS[rule.medium]);
    if (!allowed.includes(extension)) {
      body.resume();
      throw new AppError('validation', `Use one of these file types: ${allowed.join(', ')}.`);
    }
    const id = newId('ast');
    const temporary = path.join(this.dir, `.${id}.part`);
    try {
      let bytes = 0;
      await pipeline(
        body,
        async function* limit(source: AsyncIterable<Buffer>) {
          for await (const chunk of source) {
            bytes += chunk.length;
            if (bytes > rule.maxBytes) {
              const limitMb = Math.round(rule.maxBytes / 1024 ** 2);
              throw new AppError(
                'validation',
                `That file is too large. The limit is ${limitMb} MB.`,
              );
            }
            yield chunk;
          }
        },
        fs.createWriteStream(temporary),
      );
      const displayName = (name || path.basename(filename, path.extname(filename))).slice(0, 120);
      const input = { id, kind, name: displayName, extension };
      return await (kind === 'voice-sample'
        ? this.adoptVoiceSample(temporary, input)
        : this.adopt(temporary, input));
    } finally {
      await rm(temporary, { force: true });
    }
  }

  /** Adds a cut-out copy of an image. The original stays, so the user can go back to it. */
  async removeBackground(id: string, force: boolean, signal?: AbortSignal): Promise<Asset> {
    const source = this.get(id);
    if (source.kind !== 'image') throw new AppError('validation', 'Choose an image.');
    // One at a time: large pictures need a lot of memory.
    const turn = this.cutoutQueue.then(async () => {
      signal?.throwIfAborted();
      const cutoutId = newId('ast');
      const temporary = path.join(this.dir, `.${cutoutId}.png`);
      try {
        const input = { path: this.pathOf(source), outPath: temporary, force };
        await this.cutout.removeBackground(input, { signal });
        return await this.adopt(temporary, {
          id: cutoutId,
          kind: 'image',
          name: source.name,
          extension: '.png',
        });
      } finally {
        await rm(temporary, { force: true });
      }
    });
    this.cutoutQueue = turn.catch(() => {});
    return turn;
  }

  private async adoptVoiceSample(source: string, input: ImportInput): Promise<Asset> {
    const info = await this.media.probe(source).catch(() => null);
    if (!info?.hasAudio) throw new AppError('validation', "That file isn't a readable recording.");
    const cleaned = `${source}.mp3`;
    try {
      await this.media.prepareVoiceSample(source, cleaned);
      // Nothing is left of a silent recording, so there may be nothing to probe.
      const cleanedInfo = await this.media.probe(cleaned).catch(() => null);
      if ((cleanedInfo?.duration ?? 0) < MIN_SAMPLE_SECONDS) {
        throw new AppError(
          'validation',
          `Use a recording with at least ${MIN_SAMPLE_SECONDS} seconds of clear speech.`,
        );
      }
      return await this.adopt(cleaned, { ...input, extension: '.mp3' });
    } finally {
      await rm(cleaned, { force: true });
    }
  }

  /** Moves a finished file into the library after checking that it really is what it claims. */
  async adopt(source: string, input: ImportInput): Promise<Asset> {
    const { medium } = RULES[input.kind];
    const info = await this.media.probe(source).catch(() => null);
    const usable = info && (medium === 'audio' ? info.hasAudio : info.hasVideo);
    if (!usable) throw new AppError('validation', `That file isn't a readable ${medium} file.`);

    const file = `${input.id}${input.extension}`;
    const target = path.join(this.dir, file);
    const poster = medium === 'video' ? `${input.id}.poster.jpg` : null;
    try {
      if (poster) await this.media.makePoster(source, path.join(this.dir, poster));
      await rename(source, target);
      const record: AssetRecord = {
        id: input.id,
        kind: input.kind,
        name: input.name,
        mime: FORMATS[medium][input.extension] ?? 'application/octet-stream',
        size: (await stat(target)).size,
        duration: medium === 'image' ? null : info.duration,
        width: info.width,
        height: info.height,
        transparent: medium === 'image' ? await this.cutout.isTransparent(target) : null,
        file,
        poster,
        createdAt: now(),
      };
      this.records.put(record);
      const asset = toPublic(record);
      this.events.publish({ type: 'asset', asset });
      return asset;
    } catch (error) {
      await Promise.all(
        [file, poster].map((name) => name && rm(path.join(this.dir, name), { force: true })),
      );
      throw error;
    }
  }

  rename(id: string, name: string): Asset {
    const asset = toPublic(this.records.put({ ...this.get(id), name }));
    this.events.publish({ type: 'asset', asset });
    return asset;
  }

  /** Deletes partial files left behind by a crash. */
  async sweep(): Promise<void> {
    const leftovers = (await readdir(this.dir)).filter((name) => name.startsWith('.'));
    await Promise.all(leftovers.map((name) => rm(path.join(this.dir, name), { force: true })));
  }

  async remove(id: string): Promise<void> {
    const record = this.get(id);
    this.records.remove(id);
    this.events.publish({ type: 'removed', from: 'assets' });
    await rm(this.pathOf(record), { force: true });
    if (record.poster) await rm(path.join(this.dir, record.poster), { force: true });
  }
}

export function assetUrl(record: Pick<AssetRecord, 'id'>): string {
  return `/api/assets/${record.id}/file`;
}

function toPublic({ file: _file, poster, ...record }: AssetRecord): Asset {
  return {
    ...record,
    url: assetUrl(record),
    posterUrl: poster && `/api/assets/${record.id}/poster`,
  };
}
