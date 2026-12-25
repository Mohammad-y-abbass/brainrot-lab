import { appSettingsSchema, type Project, type ProjectPatch } from '@brainrot-lab/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { expect, it, vi } from 'vitest';
import EditorPage from '@/features/editor/editor-page';
import { makeCharacter, makeProject } from './fixtures';

/** Just enough server for the editor: it remembers what is saved. */
function fakeServer(project: Project) {
  const patches: ProjectPatch[] = [];
  const answers: Record<string, () => unknown> = {
    '/api/projects/p1': () => project,
    '/api/characters': () => [
      makeCharacter('nova', 'Nova', 'left'),
      makeCharacter('rex', 'Rex', 'right'),
    ],
    '/api/status': () => ({
      ffmpeg: { ok: true },
      setup: { llm: true, tts: true, voicedCharacters: 2 },
    }),
    '/api/settings': () => appSettingsSchema.parse({}),
    '/api/projects/p1/lines/rewrite': () => ({ ...project.lines[0], text: 'A better first line' }),
  };
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    if (init.method === 'PATCH') {
      const patch = JSON.parse(String(init.body)) as ProjectPatch;
      patches.push(patch);
      Object.assign(project, patch);
    }
    return Response.json(answers[path]?.() ?? []);
  });
  return { patches, saved: () => project.lines.map((line) => line.text) };
}

function openEditor() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const routes = [{ path: '/projects/:projectId', Component: EditorPage }];
  render(
    <QueryClientProvider client={client}>
      <Tooltip.Provider>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/projects/p1'] })} />
        <Toaster />
      </Tooltip.Provider>
    </QueryClientProvider>,
  );
}

/** The page loads its code first, which takes a while on a busy machine. */
const SLOW = { timeout: 5000 };

it('writes, rewrites, deletes and undoes lines, and saves the result', async () => {
  const user = userEvent.setup();
  const server = fakeServer(makeProject());
  openEditor();

  // Rex is up next, because Nova had the last line.
  const composer = await screen.findByRole('textbox', { name: 'Next line, said by Rex' }, SLOW);
  await user.type(composer, 'Toast is just bread twice.{Enter}');
  expect(screen.getByRole('textbox', { name: 'Line 4, Rex' })).toHaveProperty(
    'value',
    'Toast is just bread twice.',
  );

  // An AI suggestion changes nothing until it is accepted.
  await user.click(screen.getByRole('textbox', { name: 'Line 1, Nova' }));
  await user.click(screen.getByRole('button', { name: 'Rewrite' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Make it funnier' }));
  await screen.findByText('A better first line');
  expect(screen.getByRole('textbox', { name: 'Line 1, Nova' })).toHaveProperty(
    'value',
    'First line',
  );
  await user.click(screen.getByRole('button', { name: 'Use this' }));

  await user.click(screen.getByRole('textbox', { name: 'Line 2, Rex' }));
  const toolbar = screen.getByRole('toolbar', { name: 'Line 2 actions' });
  await user.click(within(toolbar).getByRole('button', { name: 'Delete line' }));
  expect(screen.queryByDisplayValue('Second line')).toBeNull();
  await user.keyboard('{Control>}z{/Control}');
  expect(screen.getByDisplayValue('Second line')).toBeTruthy();

  await waitFor(
    () =>
      expect(server.saved()).toEqual([
        'A better first line',
        'Second line',
        'Third line',
        'Toast is just bread twice.',
      ]),
    { timeout: 4000 },
  );
  expect(server.patches.every((patch) => Object.keys(patch).join() === 'lines')).toBe(true);
}, 15_000);
