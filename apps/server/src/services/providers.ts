import type {
  ProviderConfig,
  ProviderInput,
  ProviderKind,
  ProviderTestResult,
  ProviderType,
} from '@brainrot-lab/shared';
import type { AiRegistry, Connection, LlmClient, TtsClient } from '../ai/types';
import type { Collection } from '../db/collection';
import { AppError, notFound } from '../lib/errors';
import { newId, now } from '../lib/id';
import type { SecretBox } from '../lib/secrets';
import type { SettingsService } from './settings';

export interface ProviderRecord extends Omit<ProviderConfig, 'hasKey'> {
  sealedKey: string | null;
}

const DEFAULT_SETTING = {
  llm: 'defaultLlmId',
  tts: 'defaultTtsId',
} as const satisfies Record<ProviderKind, string>;

const KIND_LABEL: Record<ProviderKind, string> = {
  llm: 'AI model',
  tts: 'voice provider',
};

export class ProviderService {
  constructor(
    private readonly records: Collection<ProviderRecord>,
    private readonly settings: SettingsService,
    private readonly secrets: SecretBox,
    private readonly registry: AiRegistry,
  ) {}

  types(): ProviderType[] {
    return this.registry.types;
  }

  list(): ProviderConfig[] {
    return this.records.list().map(toPublic);
  }

  get(id: string): ProviderRecord {
    const record = this.records.get(id);
    if (!record) throw notFound('Provider');
    return record;
  }

  create(input: ProviderInput): ProviderConfig {
    const type = this.typeOf(input.kind, input.type);
    const timestamp = now();
    const record: ProviderRecord = {
      id: newId('prv'),
      kind: input.kind,
      type: input.type,
      name: input.name,
      model: input.model || type.defaultModel,
      enabled: input.enabled,
      ...this.seal(input.apiKey),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.records.put(record);
    if (record.enabled) this.claimDefault(record);
    return toPublic(record);
  }

  update(id: string, patch: Partial<ProviderInput>): ProviderConfig {
    const current = this.get(id);
    if (
      (patch.type && patch.type !== current.type) ||
      (patch.kind && patch.kind !== current.kind)
    ) {
      throw new AppError('bad_request', 'Add a new provider to use a different type.');
    }
    const type = this.typeOf(current.kind, current.type);
    const next: ProviderRecord = {
      ...current,
      name: patch.name ?? current.name,
      model: patch.model === undefined ? current.model : patch.model || type.defaultModel,
      enabled: patch.enabled ?? current.enabled,
      ...(patch.apiKey ? this.seal(patch.apiKey) : {}),
      updatedAt: now(),
    };
    this.records.put(next);
    if (!next.enabled) this.releaseDefault(next);
    else if (!current.enabled) this.claimDefault(next);
    return toPublic(next);
  }

  remove(id: string): void {
    const record = this.get(id);
    this.records.remove(id);
    this.releaseDefault(record);
  }

  async test(id: string): Promise<ProviderTestResult> {
    const record = this.get(id);
    const started = performance.now();
    const result = (ok: boolean, message: string): ProviderTestResult => ({
      ok,
      message,
      latencyMs: Math.round(performance.now() - started),
    });
    try {
      return result(true, await this.client(record).test());
    } catch (error) {
      if (error instanceof AppError) return result(false, error.message);
      throw error;
    }
  }

  /** Resolves an explicit provider, else the default, else any enabled one. */
  resolve(kind: ProviderKind, id?: string | null): ProviderRecord {
    if (id) {
      const record = this.get(id);
      if (record.kind !== kind) throw new AppError('bad_request', `Choose a ${KIND_LABEL[kind]}.`);
      if (!record.enabled)
        throw new AppError('not_configured', `${record.name} is turned off in Settings.`);
      return record;
    }
    const enabled = this.records.list().filter((item) => item.kind === kind && item.enabled);
    const defaultId = this.settings.get()[DEFAULT_SETTING[kind]];
    const record = enabled.find((item) => item.id === defaultId) ?? enabled.at(-1);
    if (!record) {
      throw new AppError('not_configured', `Add a ${KIND_LABEL[kind]} in Settings first.`);
    }
    return record;
  }

  llm(id?: string | null, model?: string): LlmClient {
    const connection = this.connect(this.resolve('llm', id));
    return this.registry.llm(model ? { ...connection, model } : connection);
  }

  tts(id?: string | null): TtsClient {
    return this.registry.tts(this.connect(this.resolve('tts', id)));
  }

  client(record: ProviderRecord): LlmClient | TtsClient {
    return this.registry[record.kind](this.connect(record));
  }

  connect(record: ProviderRecord): Connection {
    this.typeOf(record.kind, record.type);
    const apiKey = record.sealedKey ? this.secrets.decrypt(record.sealedKey) : null;
    if (record.sealedKey && !apiKey) {
      throw new AppError(
        'not_configured',
        `The saved key for ${record.name} can't be read any more. Enter it again in Settings.`,
      );
    }
    if (!apiKey) {
      throw new AppError('not_configured', `Add an API key for ${record.name} in Settings.`);
    }
    return {
      type: record.type,
      name: record.name,
      apiKey,
      model: record.model,
    };
  }

  private typeOf(kind: ProviderKind, type: string): ProviderType {
    const found = this.registry.types.find((item) => item.kind === kind && item.type === type);
    if (!found) throw new AppError('bad_request', `Unknown provider type "${type}".`);
    return found;
  }

  private claimDefault(record: ProviderRecord): void {
    const key = DEFAULT_SETTING[record.kind];
    if (!this.settings.get()[key]) this.settings.update({ [key]: record.id });
  }

  private releaseDefault(record: ProviderRecord): void {
    const key = DEFAULT_SETTING[record.kind];
    if (this.settings.get()[key] !== record.id) return;
    const replacement = this.records
      .list()
      .find((item) => item.kind === record.kind && item.enabled);
    this.settings.update({ [key]: replacement?.id ?? null });
  }

  private seal(apiKey?: string): Pick<ProviderRecord, 'sealedKey' | 'keyHint'> {
    if (!apiKey) return { sealedKey: null, keyHint: null };
    return {
      sealedKey: this.secrets.encrypt(apiKey),
      keyHint: apiKey.length >= 12 ? apiKey.slice(-4) : null,
    };
  }
}

function toPublic({ sealedKey, ...record }: ProviderRecord): ProviderConfig {
  return { ...record, hasKey: sealedKey !== null };
}
