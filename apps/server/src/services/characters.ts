import { readFile } from 'node:fs/promises';
import type { Character, CharacterInput } from '@brainrot-lab/shared';
import type { Collection } from '../db/collection';
import { untilAborted } from '../lib/concurrency';
import { AppError, notFound } from '../lib/errors';
import { newId, now } from '../lib/id';
import { type AssetRecord, type AssetService, assetUrl } from './assets';
import type { EventBus } from './events';
import type { ProviderRecord, ProviderService } from './providers';

export type CharacterRecord = Omit<Character, 'imageUrl' | 'talkingImageUrl' | 'voiceSampleUrl'>;

/** Long enough that nobody still has the form open. */
const UNSAVED_FILE_MS = 24 * 60 * 60 * 1000;

export class CharacterService {
  private readonly cloning = new Map<string, Promise<Character>>();

  constructor(
    private readonly records: Collection<CharacterRecord>,
    private readonly assets: AssetService,
    private readonly providers: ProviderService,
    private readonly events: EventBus,
  ) {}

  /** Oldest first, so the cast keeps its order. */
  list(): Character[] {
    return this.records
      .list()
      .reverse()
      .map((record) => this.toPublic(record));
  }

  get(id: string): Character {
    return this.toPublic(this.record(id));
  }

  create(input: CharacterInput): Character {
    this.checkFiles(input);
    const timestamp = now();
    return this.save({
      ...input,
      id: newId('chr'),
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  update(id: string, patch: Partial<CharacterInput>): Character {
    const current = this.record(id);
    this.checkFiles(patch, current);
    const sampleChanged =
      patch.voiceSampleAssetId !== undefined &&
      patch.voiceSampleAssetId !== current.voiceSampleAssetId;
    // A voice cloned from the old recording would no longer match the new one.
    const staleVoice = sampleChanged && patch.voiceSampleAssetId ? { voice: null } : {};
    const updated = this.save({ ...current, ...staleVoice, ...patch, updatedAt: now() });
    if (sampleChanged) this.discardSample(current.voiceSampleAssetId);
    return updated;
  }

  remove(id: string): void {
    const { voiceSampleAssetId } = this.record(id);
    this.records.remove(id);
    this.events.publish({ type: 'removed', from: 'characters' });
    this.discardSample(voiceSampleAssetId);
  }

  /** Deletes pictures and recordings that no character uses, such as the original of a cut-out. */
  async discardUnusedFiles(): Promise<void> {
    const cutoff = Date.now() - UNSAVED_FILE_MS;
    const used = new Set(
      this.records
        .list()
        .flatMap((character) => [
          character.imageAssetId,
          character.talkingImageAssetId,
          character.voiceSampleAssetId,
        ]),
    );
    for (const { id, createdAt } of [
      ...this.assets.list('image'),
      ...this.assets.list('voice-sample'),
    ]) {
      if (!used.has(id) && Date.parse(createdAt) < cutoff) await this.assets.remove(id);
    }
  }

  /** A recording of someone's voice shouldn't outlive its last use. */
  private discardSample(id: string | null): void {
    const inUse = this.records.list().some((character) => character.voiceSampleAssetId === id);
    if (id && !inUse && this.assets.find(id)) void this.assets.remove(id);
  }

  /** Clones the character's voice sample and starts using the result. */
  async cloneVoice(id: string, providerId?: string): Promise<Character> {
    const { name, voiceSampleAssetId } = this.record(id);
    const sample = this.assets.find(voiceSampleAssetId);
    if (!sample) throw missingSample(name);
    const provider = this.providers.resolve('tts', providerId);
    // Every clone takes a slot in the user's account, so requests at the same time share one.
    const key = [id, sample.id, provider.id].join();
    let clone = this.cloning.get(key);
    if (!clone) {
      clone = this.startClone(id, sample, provider).finally(() => this.cloning.delete(key));
      this.cloning.set(key, clone);
    }
    return clone;
  }

  private async startClone(
    id: string,
    sample: AssetRecord,
    provider: ProviderRecord,
  ): Promise<Character> {
    const { name, voice: previous } = this.record(id);
    const { id: voiceId, name: label } = await this.providers.tts(provider.id).cloneVoice({
      name,
      file: await readFile(this.assets.pathOf(sample)),
      filename: sample.file,
      mime: sample.mime,
    });
    // The user may have moved on to another recording or voice in the meantime.
    const current = this.record(id);
    const replaced = current.voiceSampleAssetId !== sample.id;
    const chosen = current.voice !== null && current.voice.voiceId !== previous?.voiceId;
    if (replaced || chosen) return this.toPublic(current);
    const speed = current.voice?.speed ?? 1;
    return this.update(id, { voice: { providerId: provider.id, voiceId, label, speed } });
  }

  /** Throws when someone listed can't get a voice, saying what to do about it. */
  checkVoices(ids: string[]): void {
    this.uncloned(ids);
  }

  /** Clones the sample of everyone listed who has no voice, or whose provider was removed. */
  async ensureVoices(ids: string[], signal?: AbortSignal): Promise<Character[]> {
    for (const { id, name } of this.uncloned(ids)) {
      const { voice } = await untilAborted(this.cloneVoice(id), signal);
      if (!voice) {
        throw new AppError(
          'conflict',
          `${name}'s voice sample changed while it was being cloned. Render again.`,
        );
      }
    }
    return ids.map((id) => this.get(id));
  }

  /** Those who still have to be cloned. A voice made earlier is never replaced silently. */
  private uncloned(ids: string[]): CharacterRecord[] {
    const providers = new Map(this.providers.list().map((provider) => [provider.id, provider]));
    return ids
      .map((id) => this.record(id))
      .filter(({ name, voice, voiceSampleAssetId }) => {
        const provider = voice && providers.get(voice.providerId);
        if (provider && !provider.enabled) {
          throw new AppError(
            'not_configured',
            `${name}'s voice uses ${provider.name}, which is turned off. Turn it on in Settings.`,
          );
        }
        if (!provider && !this.assets.find(voiceSampleAssetId)) throw missingSample(name);
        return !provider;
      });
  }

  private record(id: string): CharacterRecord {
    const record = this.records.get(id);
    if (!record) throw notFound('Character');
    return record;
  }

  private save(record: CharacterRecord): Character {
    const character = this.toPublic(this.records.put(record));
    this.events.publish({ type: 'character', character });
    return character;
  }

  /** Only new choices are checked, so a file deleted earlier doesn't block other edits. */
  private checkFiles(input: Partial<CharacterInput>, current?: CharacterRecord): void {
    for (const key of ['imageAssetId', 'talkingImageAssetId'] as const) {
      const id = input[key];
      if (id && id !== current?.[key] && this.assets.find(id)?.kind !== 'image') {
        throw new AppError('validation', 'Upload the picture again.');
      }
    }
    const sample = input.voiceSampleAssetId;
    if (
      sample &&
      sample !== current?.voiceSampleAssetId &&
      this.assets.find(sample)?.kind !== 'voice-sample'
    ) {
      throw new AppError('validation', 'Upload the voice sample again.');
    }
  }

  private toPublic(record: CharacterRecord): Character {
    const urlOf = (id: string | null) => {
      const asset = this.assets.find(id);
      return asset && assetUrl(asset);
    };
    return {
      ...record,
      imageUrl: urlOf(record.imageAssetId),
      talkingImageUrl: urlOf(record.talkingImageAssetId),
      voiceSampleUrl: urlOf(record.voiceSampleAssetId),
    };
  }
}

const missingSample = (name: string) =>
  new AppError('validation', `Upload a voice sample for ${name} first.`);
