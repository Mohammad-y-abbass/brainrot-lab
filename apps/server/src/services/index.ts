import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Project } from '@brainrot-lab/shared';
import type { AiRegistry } from '../ai/types';
import type { Config } from '../config';
import { Collection } from '../db/collection';
import type { SecretBox } from '../lib/secrets';
import { type AssetRecord, AssetService } from './assets';
import { type CharacterRecord, CharacterService } from './characters';
import { EventBus } from './events';
import type { CutoutEngine, MediaEngine } from './media';
import { ProjectService } from './projects';
import { type ProviderRecord, ProviderService } from './providers';
import { type RenderRecord, RenderService } from './renders';
import { ScriptService } from './scripts';
import { type SettingsDocument, SettingsService } from './settings';
import { SpeechService } from './speech';

const MAINTENANCE_INTERVAL_MS = 6 * 60 * 60 * 1000;

interface Dependencies {
  config: Config;
  db: DatabaseSync;
  secrets: SecretBox;
  registry: AiRegistry;
  media: MediaEngine;
  cutout: CutoutEngine;
  log: (error: unknown, message: string) => void;
}

export type Services = ReturnType<typeof createServices>;

export function createServices({
  config,
  db,
  secrets,
  registry,
  media,
  cutout,
  log,
}: Dependencies) {
  const events = new EventBus();
  const settings = new SettingsService(new Collection<SettingsDocument>(db, 'settings'));
  const providers = new ProviderService(
    new Collection<ProviderRecord>(db, 'providers'),
    settings,
    secrets,
    registry,
  );
  const assets = new AssetService(
    new Collection<AssetRecord>(db, 'assets'),
    path.join(config.storageDir, 'assets'),
    media,
    cutout,
    events,
  );
  const characters = new CharacterService(
    new Collection<CharacterRecord>(db, 'characters'),
    assets,
    providers,
    events,
  );
  const projects = new ProjectService(new Collection<Project>(db, 'projects'), settings, events);
  const scripts = new ScriptService(providers, characters, settings);
  const speech = new SpeechService(providers, path.join(config.storageDir, 'cache/speech'));
  let maintenance: NodeJS.Timeout | undefined;
  const renders = new RenderService({
    records: new Collection<RenderRecord>(db, 'renders'),
    dir: path.join(config.storageDir, 'renders'),
    projects,
    characters,
    assets,
    providers,
    settings,
    speech,
    media,
    events,
    log,
  });

  const maintain = () =>
    Promise.all([renders.prune(), speech.prune(), characters.discardUnusedFiles()]).catch((error) =>
      log(error, 'Cleanup failed'),
    );

  return {
    assets,
    characters,
    events,
    media,
    projects,
    providers,
    renders,
    scripts,
    settings,
    speech,
    async start(): Promise<void> {
      await assets.sweep();
      renders.start();
      void maintain();
      maintenance = setInterval(maintain, MAINTENANCE_INTERVAL_MS).unref();
    },
    async stop(): Promise<void> {
      clearInterval(maintenance);
      await renders.stop();
    },
  };
}
