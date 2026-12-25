import { type AppSettings, appSettingsSchema } from '@brainrot-lab/shared';
import type { Collection } from '../db/collection';
import { parse } from '../lib/validate';

export interface SettingsDocument {
  id: string;
  value: unknown;
}

const ID = 'app';

export class SettingsService {
  constructor(private readonly documents: Collection<SettingsDocument>) {}

  get(): AppSettings {
    return appSettingsSchema.parse(this.documents.get(ID)?.value ?? {});
  }

  update(patch: Partial<AppSettings>): AppSettings {
    const value = parse(appSettingsSchema, { ...this.get(), ...patch });
    this.documents.put({ id: ID, value });
    return value;
  }
}
