import type { ProviderConfig } from '@brainrot-lab/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { beforeEach, expect, it, vi } from 'vitest';
import { ModelPicker } from '@/features/settings/providers/model-picker';
import { api } from '@/lib/api';

const provider = { id: 'p', name: 'Claude', model: 'opus', hasKey: true } as ProviderConfig;

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Tooltip.Provider>
        <ModelPicker provider={provider} />
      </Tooltip.Provider>
    </QueryClientProvider>,
  );
  return userEvent.click(screen.getByRole('button', { name: 'Model for Claude: opus' }));
}

let update: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  update = vi.spyOn(api.providers, 'update').mockResolvedValue(provider);
  vi.spyOn(api.providers, 'models').mockResolvedValue([
    { id: 'opus', name: 'Claude Opus' },
    { id: 'haiku', name: 'Claude Haiku' },
  ]);
});

it('lists the models, finds one by name and saves it', async () => {
  await open();
  expect(await screen.findByRole('button', { name: /Claude Opus/, pressed: true })).toBeTruthy();
  await userEvent.type(screen.getByRole('searchbox'), 'HAI');
  expect(screen.queryByRole('button', { name: /Claude Opus/ })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: /Claude Haiku/ }));
  expect(update).toHaveBeenCalledWith('p', { model: 'haiku' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('accepts a typed name when the list can’t be loaded', async () => {
  vi.mocked(api.providers.models).mockRejectedValue(new Error('offline'));
  await open();
  await screen.findByText(/You can still type/);
  await userEvent.type(screen.getByRole('searchbox'), 'sonnet');
  await userEvent.click(screen.getByRole('button', { name: 'Use “sonnet”' }));
  expect(update).toHaveBeenCalledWith('p', { model: 'sonnet' });
});
