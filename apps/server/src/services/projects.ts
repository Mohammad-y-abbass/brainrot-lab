import {
  briefSchema,
  type Project,
  type ProjectPatch,
  type ProjectSummary,
  type Render,
} from '@brainrot-lab/shared';
import type { Collection } from '../db/collection';
import { notFound } from '../lib/errors';
import { newId, now } from '../lib/id';
import type { EventBus } from './events';
import type { SettingsService } from './settings';

const NOT_IN_VIDEO = new Set(['title', 'publishKit']);

export class ProjectService {
  constructor(
    private readonly records: Collection<Project>,
    private readonly settings: SettingsService,
    private readonly events: EventBus,
  ) {}

  /** Most recently edited first. */
  summaries(latestRenders: Map<string, Render>): ProjectSummary[] {
    return this.records
      .list()
      .map((project) => ({
        id: project.id,
        title: project.title,
        lineCount: project.lines.length,
        cast: project.cast,
        format: project.video.format,
        latestRender: latestRenders.get(project.id) ?? null,
        updatedAt: project.updatedAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  get(id: string): Project {
    const project = this.records.get(id);
    if (!project) throw notFound('Project');
    return project;
  }

  find(id: string): Project | undefined {
    return this.records.get(id);
  }

  create(input: ProjectPatch): Project {
    const { language, video } = this.settings.get();
    const timestamp = now();
    return this.records.put({
      id: newId('prj'),
      title: input.title ?? 'Untitled video',
      brief: input.brief ?? briefSchema.parse({ language }),
      cast: input.cast ?? [],
      lines: input.lines ?? [],
      video: input.video ?? video,
      publishKit: input.publishKit ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }

  update(id: string, patch: ProjectPatch): Project {
    const project = this.get(id);
    // Renaming or writing a description doesn't make the finished video out of date.
    const changesVideo = Object.keys(patch).some((key) => !NOT_IN_VIDEO.has(key));
    const updatedAt = changesVideo ? now() : project.updatedAt;
    return this.records.put({ ...project, ...patch, updatedAt });
  }

  duplicate(id: string, changes: ProjectPatch = {}): Project {
    const source = this.get(id);
    return this.create({
      ...source,
      title: `${source.title.slice(0, 133)} (copy)`,
      ...changes,
    });
  }

  remove(id: string): void {
    if (!this.records.remove(id)) throw notFound('Project');
    this.events.publish({ type: 'removed', from: 'projects' });
  }
}
