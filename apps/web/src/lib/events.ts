import type { Asset, Character, Render, ServerEvent } from '@brainrot-lab/shared';
import { API_PREFIX } from '@brainrot-lab/shared';
import type { QueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import { queries } from './queries';

type Connection = 'connecting' | 'open' | 'lost';
export const useConnection = create<{ state: Connection }>(() => ({ state: 'connecting' }));

function replace<T extends { id: string }>(list: T[], item: T): T[] | null {
  const index = list.findIndex((entry) => entry.id === item.id);
  return index === -1 ? null : list.with(index, item);
}

/** Renders and assets are listed newest first, characters oldest first. */
const upsertFirst = <T extends { id: string }>(list: T[] | undefined, item: T) =>
  list && (replace(list, item) ?? [item, ...list]);
const upsertLast = <T extends { id: string }>(list: T[] | undefined, item: T) =>
  list && (replace(list, item) ?? [...list, item]);

/** What still has to be set up depends on characters, services and backgrounds. */
export function refreshSetup(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: queries.status().queryKey });
}

export function applyServerEvent(client: QueryClient, event: ServerEvent): void {
  switch (event.type) {
    case 'render': {
      const { render } = event;
      client.setQueryData<Render[]>(queries.renders().queryKey, (list) =>
        upsertFirst(list, render),
      );
      client.setQueryData(queries.projects().queryKey, (list) =>
        list?.map((project) => {
          if (project.id !== render.projectId) return project;
          const current = project.latestRender;
          const isNewer =
            !current || current.id === render.id || current.createdAt <= render.createdAt;
          return isNewer ? { ...project, latestRender: render } : project;
        }),
      );
      return;
    }
    case 'render-deleted':
      client.setQueryData<Render[]>(queries.renders().queryKey, (list) =>
        list?.filter((render) => render.id !== event.id),
      );
      void client.invalidateQueries({ queryKey: queries.projects().queryKey });
      return;
    case 'removed':
      void client.invalidateQueries({ queryKey: [event.from] });
      if (event.from !== 'projects') refreshSetup(client);
      return;
    case 'character':
      client.setQueryData<Character[]>(queries.characters().queryKey, (list) =>
        upsertLast(list, event.character),
      );
      refreshSetup(client);
      return;
    case 'asset':
      client.setQueryData<Asset[]>(queries.assets(event.asset.kind).queryKey, (list) =>
        upsertFirst(list, event.asset),
      );
      if (event.asset.kind === 'background') refreshSetup(client);
  }
}

/**
 * Adds a render from the response that started it. Its live events can overtake that response, and
 * they are newer, so one that is already known is left alone.
 */
export function addStartedRender(client: QueryClient, render: Render): void {
  const known = client.getQueryData(queries.renders().queryKey);
  if (known?.some((entry) => entry.id === render.id)) return;
  applyServerEvent(client, { type: 'render', render });
}

const EVENT_NAMES = ['render', 'render-deleted', 'removed', 'character', 'asset'] as const;
const MAX_RETRY_MS = 15_000;

/** Keeps one event stream open and feeds it into the query cache. Returns a disposer. */
export function connectEvents(
  client: QueryClient,
  onEvent?: (event: ServerEvent) => void,
): () => void {
  let source: EventSource | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let attempt = 0;
  let missedEvents = false;

  const open = () => {
    source = new EventSource(`${API_PREFIX}/events`);
    source.onopen = () => {
      attempt = 0;
      useConnection.setState({ state: 'open' });
      if (missedEvents) void client.invalidateQueries();
      missedEvents = false;
    };
    source.onerror = () => {
      // The browser's own retry gives up on HTTP errors, so reconnects are handled here.
      source?.close();
      missedEvents = true;
      attempt += 1;
      if (attempt > 1) useConnection.setState({ state: 'lost' });
      clearTimeout(timer);
      timer = setTimeout(open, Math.min(1000 * 2 ** (attempt - 1), MAX_RETRY_MS));
    };
    for (const name of EVENT_NAMES) {
      source.addEventListener(name, (message: MessageEvent<string>) => {
        const event = JSON.parse(message.data) as ServerEvent;
        applyServerEvent(client, event);
        onEvent?.(event);
      });
    }
  };

  const reconnectNow = () => {
    if (source?.readyState !== EventSource.CLOSED) return;
    clearTimeout(timer);
    open();
  };
  window.addEventListener('online', reconnectNow);
  open();

  return () => {
    window.removeEventListener('online', reconnectNow);
    clearTimeout(timer);
    source?.close();
  };
}
