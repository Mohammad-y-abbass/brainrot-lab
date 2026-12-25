import type { AssetKind, Render } from '@brainrot-lab/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './api';
import { pendingSave } from './pending-saves';

/** Every query in the app, so keys and fetchers live in exactly one place. */
export const queries = {
  status: () => queryOptions({ queryKey: ['status'], queryFn: api.status }),
  projects: () => queryOptions({ queryKey: ['projects'], queryFn: api.projects.list }),
  project: (id: string) =>
    queryOptions({
      queryKey: ['project', id],
      queryFn: async () => {
        // A save started while leaving the editor must land before we read the project back.
        await pendingSave(id);
        return api.projects.get(id);
      },
    }),
  renders: () => queryOptions({ queryKey: ['renders'], queryFn: api.renders.list }),
  projectRenders: (projectId: string) =>
    queryOptions({
      queryKey: ['renders'],
      queryFn: api.renders.list,
      select: (renders: Render[]) => renders.filter((render) => render.projectId === projectId),
    }),
  characters: () => queryOptions({ queryKey: ['characters'], queryFn: api.characters.list }),
  assets: (kind: AssetKind) =>
    queryOptions({ queryKey: ['assets', kind], queryFn: () => api.assets.list(kind) }),
  providerTypes: () =>
    queryOptions({
      queryKey: ['provider-types'],
      queryFn: api.providers.types,
      staleTime: Number.POSITIVE_INFINITY,
    }),
  providers: () => queryOptions({ queryKey: ['providers'], queryFn: api.providers.list }),
  models: (providerId: string) =>
    queryOptions({
      queryKey: ['models', providerId],
      queryFn: () => api.providers.models(providerId),
      retry: false,
    }),
  voices: (providerId: string) =>
    queryOptions({
      queryKey: ['voices', providerId],
      queryFn: () => api.providers.voices(providerId),
      retry: false,
    }),
  settings: () => queryOptions({ queryKey: ['settings'], queryFn: api.settings.get }),
};
