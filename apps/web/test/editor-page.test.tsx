import {
  appSettingsSchema,
  type GenerateScriptResult,
  type Project,
  type ScriptLine,
  type SystemStatus,
} from '@brainrot-lab/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { StrictMode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { Toaster, toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EditorPage from '@/features/editor/editor-page';
import { dismissScript } from '@/features/editor/script/script-jobs';
import { ApiError, api } from '@/lib/api';
import { makeCharacter, makeLine, makeProject } from './fixtures';

let projects: Map<string, Project>;
const script: GenerateScriptResult = {
  title: 'Written title',
  cast: ['nova'],
  lines: [makeLine('new', 'nova', 'Written by the model')],
};

/** A model whose answer arrives when the test says so. */
function slowModel() {
  let answer: (result: GenerateScriptResult) => void = () => {};
  let refuse: (error: Error) => void = () => {};
  const generate = vi.spyOn(api, 'generateScript').mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        answer = resolve;
        refuse = reject;
      }),
  );
  return {
    generate,
    answer: () => act(async () => answer(script)),
    refuse: (error: Error) => act(async () => refuse(error)),
  };
}

function open(path: string, state?: { write: boolean }) {
  const routes = [
    { path: '/', element: <p>Home</p> },
    { path: '/projects/:projectId', Component: EditorPage },
  ];
  const router = createMemoryRouter(routes, { initialEntries: [{ pathname: path, state }] });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <Tooltip.Provider>
          <RouterProvider router={router} />
          <Toaster />
        </Tooltip.Provider>
      </QueryClientProvider>
    </StrictMode>,
  );
  return (to: string | number) =>
    act(async () => {
      await (typeof to === 'number' ? router.navigate(to) : router.navigate(to));
    });
}
const lineField = (name: string) => screen.findByRole('textbox', { name });

beforeEach(() => {
  toast.dismiss();
  for (const id of ['a', 'b']) dismissScript(id);
  projects = new Map([
    ['a', makeProject({ id: 'a', title: 'Project A' })],
    ['b', makeProject({ id: 'b', title: 'Untitled video', lines: [] })],
  ]);
  const get = async (id: string) => structuredClone(projects.get(id) as Project);
  vi.spyOn(api.projects, 'get').mockImplementation(get);
  vi.spyOn(api.projects, 'list').mockResolvedValue([]);
  vi.spyOn(api.projects, 'update').mockImplementation(async (id, patch) => {
    projects.set(id, { ...(projects.get(id) as Project), ...patch });
    return get(id);
  });
  vi.spyOn(api.characters, 'list').mockResolvedValue([
    makeCharacter('nova', 'Nova', 'left'),
    makeCharacter('rex', 'Rex', 'right'),
  ]);
  vi.spyOn(api.renders, 'list').mockResolvedValue([]);
  vi.spyOn(api.assets, 'list').mockResolvedValue([]);
  vi.spyOn(api.providers, 'list').mockResolvedValue([]);
  vi.spyOn(api.settings, 'get').mockResolvedValue(appSettingsSchema.parse({}));
  const setup = { llm: true, tts: true } as SystemStatus['setup'];
  vi.spyOn(api, 'status').mockResolvedValue({
    setup,
    ffmpeg: { ok: true, version: null },
  } as SystemStatus);
});

it('opens a project again after going to another one and back', async () => {
  const go = open('/projects/a');
  await screen.findByDisplayValue('Project A');
  await go('/projects/b');
  await screen.findByDisplayValue('Untitled video');
  await go(-1);
  await screen.findByDisplayValue('Project A');
});

describe('writing a script', () => {
  it('asks the model once, although StrictMode runs effects twice', async () => {
    const model = slowModel();
    open('/projects/b', { write: true });
    await screen.findByText('Writing your script');
    expect(model.generate).toHaveBeenCalledOnce();
    await model.answer();
    await screen.findByDisplayValue('Written by the model');
    expect(screen.getByDisplayValue('Written title')).toBeTruthy();
  });

  it('keeps a title the person typed', async () => {
    projects.set('b', { ...(projects.get('b') as Project), title: 'My own title' });
    const model = slowModel();
    open('/projects/b', { write: true });
    await screen.findByText('Writing your script');
    await model.answer();
    await screen.findByDisplayValue('Written by the model');
    expect(screen.getByDisplayValue('My own title')).toBeTruthy();
  });

  it('finishes and saves after the editor is left', async () => {
    const model = slowModel();
    const go = open('/projects/b', { write: true });
    await screen.findByText('Writing your script');
    await go('/');
    await model.answer();
    await screen.findByText('The script for “Written title” is ready');
    expect(projects.get('b')?.lines[0]?.text).toBe('Written by the model');
    await go('/projects/b');
    await screen.findByDisplayValue('Written by the model');
  });

  it('still shows the writing when the project is opened again', async () => {
    const model = slowModel();
    const go = open('/projects/b', { write: true });
    await screen.findByText('Writing your script');
    await go('/');
    await go('/projects/b');
    await screen.findByText('Writing your script');
    await model.answer();
    await screen.findByDisplayValue('Written by the model');
  });

  it('never replaces lines that changed after the editor was left', async () => {
    const model = slowModel();
    const go = open('/projects/b', { write: true });
    await screen.findByText('Writing your script');
    await go('/');
    const mine = [makeLine('mine', 'rex', 'Typed on another device')];
    projects.set('b', { ...(projects.get('b') as Project), lines: mine });
    await model.answer();
    await screen.findByText('“Untitled video” kept your own lines');
    expect(projects.get('b')?.lines).toEqual(mine);
  });

  it('says so when it fails, also from elsewhere', async () => {
    const model = slowModel();
    const go = open('/projects/b', { write: true });
    await screen.findByText('Writing your script');
    await go('/');
    await model.refuse(new ApiError('provider', 'The model is busy', 502));
    await screen.findByText('The model is busy');
    await go('/projects/b');
    await screen.findByRole('heading', { name: 'The script wasn’t written' });
  });
});

it('drops deleted characters from the cast', async () => {
  const cast = ['nova', 'ghost'];
  projects.set('b', { ...(projects.get('b') as Project), cast });
  const model = slowModel();
  open('/projects/b');
  await waitFor(() => expect(projects.get('b')?.cast).toEqual(['nova']), { timeout: 3000 });
  await userEvent.click(screen.getByRole('button', { name: 'Write it with AI' }));
  await userEvent.type(screen.getByRole('textbox', { name: 'Idea' }), 'Toast');
  await userEvent.click(screen.getByRole('button', { name: 'Write script' }));
  expect(model.generate.mock.calls[0]?.[0].cast).toEqual(['nova']);
});

it('takes only the words from a rewrite, keeping what was set meanwhile', async () => {
  let answer: (line: ScriptLine) => void = () => {};
  vi.spyOn(api.projects, 'rewriteLine').mockImplementation(
    () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  );
  open('/projects/a');
  await userEvent.click(await lineField('Line 1, Nova'));
  await userEvent.click(screen.getByRole('button', { name: 'Rewrite' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Make it funnier' }));
  await userEvent.click(screen.getByRole('button', { name: 'Mark as punchline' }));
  await act(async () => answer(makeLine('a', 'nova', 'Funnier line')));
  await userEvent.click(await screen.findByRole('button', { name: 'Use this' }));
  expect(screen.getByDisplayValue('Funnier line')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Punchline: on' })).toBeTruthy();
});

it('keeps a half-typed line when the layout changes', async () => {
  const phone = { matches: false, listeners: new Set<() => void>() };
  const original = window.matchMedia;
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    query === '(width < 45rem)'
      ? ({
          get matches() {
            return phone.matches;
          },
          addEventListener: (_: string, listener: () => void) => phone.listeners.add(listener),
          removeEventListener: (_: string, listener: () => void) =>
            phone.listeners.delete(listener),
        } as unknown as MediaQueryList)
      : original(query),
  );
  open('/projects/a');
  await userEvent.type(await lineField('Next line, said by Rex'), 'Half a thought');
  act(() => {
    phone.matches = true;
    for (const listener of phone.listeners) listener();
  });
  await screen.findByRole('tab', { name: 'Script' });
  expect(screen.getByDisplayValue('Half a thought')).toBeTruthy();
});

describe('keyboard', () => {
  it('moves to the line before when Backspace deletes an empty one', async () => {
    open('/projects/a');
    await userEvent.click(await lineField('Line 2, Rex'));
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(await lineField('Line 3, Nova'));
    await userEvent.keyboard('{Backspace}');
    expect(document.activeElement).toBe(await lineField('Line 2, Rex'));
  });

  it('leaves undo in the message box to the message box', async () => {
    open('/projects/a');
    await userEvent.click(await lineField('Line 1, Nova'));
    await userEvent.keyboard('!');
    const box = await lineField('Next line, said by Rex');
    await userEvent.type(box, 'Half a thought');
    await userEvent.keyboard('{Control>}z{/Control}');
    expect(screen.getByDisplayValue('First line!')).toBeTruthy();
  });
});
