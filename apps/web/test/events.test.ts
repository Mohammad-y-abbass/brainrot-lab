import type { Asset, Render } from '@brainrot-lab/shared';
import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { addStartedRender, applyServerEvent } from '@/lib/events';
import { queries } from '@/lib/queries';
import { makeCharacter } from './fixtures';

it('feeds live events into the cache', () => {
  const client = new QueryClient();
  const renders = queries.renders().queryKey;
  const render = { id: 'r1', projectId: 'p1', progress: 0.1, createdAt: '1' } as Render;
  client.setQueryData(renders, []);
  applyServerEvent(client, { type: 'render', render });
  applyServerEvent(client, { type: 'render', render: { ...render, progress: 0.6 } });
  expect(client.getQueryData(renders)).toMatchObject([{ id: 'r1', progress: 0.6 }]);
  applyServerEvent(client, { type: 'render-deleted', id: 'r1' });
  expect(client.getQueryData(renders)).toEqual([]);

  const backgrounds = queries.assets('background').queryKey;
  const asset = { id: 'bg', kind: 'background' } as Asset;
  client.setQueryData(backgrounds, []);
  applyServerEvent(client, { type: 'asset', asset });
  expect(client.getQueryData(backgrounds)).toEqual([asset]);

  // Not loaded yet: the first fetch will bring it, so nothing is made up.
  applyServerEvent(client, { type: 'character', character: makeCharacter('n', 'Nova', 'left') });
  expect(client.getQueryData(queries.characters().queryKey)).toBeUndefined();
});

it('keeps a live event that overtook the response of the request that started the render', () => {
  const client = new QueryClient();
  const { queryKey } = queries.renders();
  const queued = { id: 'r1', projectId: 'p1', status: 'queued', createdAt: '1' } as Render;
  client.setQueryData(queryKey, []);
  applyServerEvent(client, { type: 'render', render: { ...queued, status: 'failed' } });
  addStartedRender(client, queued);
  expect(client.getQueryData(queryKey)).toMatchObject([{ status: 'failed' }]);
});
