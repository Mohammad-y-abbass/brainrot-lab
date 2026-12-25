import {
  type Asset,
  appSettingsSchema,
  type Character,
  type ProviderConfig,
  type SystemStatus,
} from '@brainrot-lab/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CharacterDialog } from '@/features/characters/character-dialog';
import { voiceInfo } from '@/features/characters/voice-state';
import { api } from '@/lib/api';
import { makeCharacter } from './fixtures';

const asset = (id: string, extra: Partial<Asset> = {}) =>
  ({ id, name: id, url: `/${id}`, duration: null, transparent: false, ...extra }) as Asset;
const photo = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
const recording = new File(['x'], 'voice.mp3', { type: 'audio/mpeg' });

function open(voices = true, target: Character | 'new' = 'new') {
  const setup = { llm: true, tts: voices, characters: 0 } as SystemStatus['setup'];
  vi.spyOn(api, 'status').mockResolvedValue({ setup } as SystemStatus);
  const onSaved = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <Tooltip.Provider>
        <MemoryRouter>
          <CharacterDialog target={target} onClose={() => {}} onSaved={onSaved} />
        </MemoryRouter>
      </Tooltip.Provider>
    </QueryClientProvider>,
  );
  return { onSaved, unmount };
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  vi.spyOn(api.characters, 'list').mockResolvedValue([]);
  vi.spyOn(api.assets, 'list').mockResolvedValue([]);
  vi.spyOn(api.assets, 'remove').mockResolvedValue();
  vi.spyOn(api.providers, 'list').mockResolvedValue([
    { id: 'p', kind: 'tts', name: 'Fish Audio', enabled: true } as ProviderConfig,
  ]);
  vi.spyOn(api.settings, 'get').mockResolvedValue(appSettingsSchema.parse({}));
  vi.spyOn(api.assets, 'upload').mockImplementation(async (kind) =>
    kind === 'image' ? asset('photo') : asset('voice', { transparent: null, duration: 20 }),
  );
  vi.spyOn(api.characters, 'create').mockImplementation(async (input) => ({
    ...makeCharacter('new', input.name, 'left'),
    ...input,
  }));
});

describe('adding a character', () => {
  it('cuts out the picture, asks for consent, then clones the voice', async () => {
    const cut = vi.spyOn(api.assets, 'removeBackground').mockResolvedValue(asset('cutout'));
    const clone = vi.spyOn(api.characters, 'cloneVoice').mockImplementation(
      async (id): Promise<Character> => ({
        ...makeCharacter(id, 'Bob', 'left'),
        voice: { providerId: 'p', voiceId: 'v', label: 'Bob', speed: 1 },
      }),
    );
    const { onSaved } = open();
    await userEvent.upload(screen.getByLabelText('Picture file'), photo);
    await screen.findByRole('radio', { name: 'Background removed', checked: true });
    expect(cut).toHaveBeenCalledWith('photo', false);

    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Bob');
    await userEvent.upload(screen.getByLabelText('Voice sample file'), recording);
    await screen.findByRole('checkbox', { name: 'I have permission to use this voice.' });
    await press('Add character');
    expect(api.characters.create).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('checkbox'));
    await press('Add character');
    await screen.findByRole('button', { name: 'Hear it' });
    expect(api.characters.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Bob', imageAssetId: 'cutout', voiceSampleAssetId: 'voice' }),
    );
    expect(clone).toHaveBeenCalledWith('new', expect.anything());
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it('leaves an already transparent picture alone', async () => {
    const cut = vi.spyOn(api.assets, 'removeBackground');
    vi.mocked(api.assets.upload).mockResolvedValue(asset('clear', { transparent: true }));
    open();
    await userEvent.upload(screen.getByLabelText('Picture file'), photo);
    await screen.findByRole('button', { name: 'Change picture' });
    expect(cut).not.toHaveBeenCalled();
    expect(screen.queryByText('Original')).toBeNull();
  });

  it('keeps the original when the background can’t be removed', async () => {
    const cut = vi.spyOn(api.assets, 'removeBackground').mockRejectedValue(new Error('no'));
    open();
    await userEvent.upload(screen.getByLabelText('Picture file'), photo);
    await screen.findByText(/original picture is used for now/);
    await press('Try to remove it anyway');
    await waitFor(() => expect(cut).toHaveBeenLastCalledWith('photo', true));
    await screen.findByText(/original picture is used for now/);
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Bob');
    await press('Add character');
    await waitFor(() =>
      expect(api.characters.create).toHaveBeenCalledWith(
        expect.objectContaining({ imageAssetId: 'photo' }),
      ),
    );
  });

  it('waits for the recording to be saved', async () => {
    vi.spyOn(api.assets, 'removeBackground').mockResolvedValue(asset('cutout'));
    let finish: (sample: Asset) => void = () => {};
    vi.mocked(api.assets.upload).mockImplementation((kind) =>
      kind === 'image'
        ? Promise.resolve(asset('photo'))
        : new Promise((resolve) => {
            finish = resolve;
          }),
    );
    open(false);
    await userEvent.upload(screen.getByLabelText('Picture file'), photo);
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Bob');
    await userEvent.upload(screen.getByLabelText('Voice sample file'), recording);
    const save = screen.getByRole('button', { name: 'Saving the voice sample' });
    expect(save).toHaveProperty('disabled', true);
    finish(asset('voice', { transparent: null }));
    await userEvent.click(await screen.findByRole('checkbox'));
    await press('Add character');
    await screen.findByRole('heading', { name: 'Meet Bob' });
    expect(vi.mocked(api.characters.create).mock.calls[0]?.[0].voiceSampleAssetId).toBe('voice');
  });

  it('saves the sample and says so when no voice service is connected yet', async () => {
    vi.spyOn(api.assets, 'removeBackground').mockResolvedValue(asset('cutout'));
    const clone = vi.spyOn(api.characters, 'cloneVoice');
    open(false);
    await userEvent.upload(screen.getByLabelText('Picture file'), photo);
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Bob');
    await userEvent.upload(screen.getByLabelText('Voice sample file'), recording);
    await userEvent.click(await screen.findByRole('checkbox'));
    await press('Add character');
    await screen.findByRole('heading', { name: 'Meet Bob' });
    expect(screen.getByText(/voice sample is stored now/)).toBeTruthy();
    expect(clone).not.toHaveBeenCalled();
  });
});

describe('editing a character', () => {
  const existing: Character = {
    ...makeCharacter('bob', 'Bob', 'left'),
    imageAssetId: 'photo',
    imageUrl: '/photo',
    talkingImageAssetId: 'gone',
    talkingImageUrl: null,
    voiceSampleAssetId: 'sample',
    voiceSampleUrl: '/sample',
  };

  it('sends only what changed, and clears files that no longer exist', async () => {
    const update = vi.spyOn(api.characters, 'update').mockResolvedValue(existing);
    open(true, existing);
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'by');
    await press('Save changes');
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith('bob', { name: 'Bobby', talkingImageAssetId: null }),
    );
  });

  it('sends nothing when nothing changed', async () => {
    const update = vi.spyOn(api.characters, 'update');
    open(true, { ...existing, talkingImageAssetId: null });
    await press('Save changes');
    expect(update).not.toHaveBeenCalled();
  });
});

describe('voice recordings', () => {
  const cloned: Character = {
    ...makeCharacter('bob', 'Bob', 'left'),
    imageAssetId: 'photo',
    imageUrl: '/photo',
    voice: { providerId: 'p', voiceId: 'clone', label: 'Bob', speed: 1 },
    voiceSampleAssetId: 'sample',
    voiceSampleUrl: '/sample',
  };
  const upload = () => userEvent.upload(screen.getByLabelText('Voice sample file'), recording);

  it('changes the speed of a cloned voice without touching its recording', async () => {
    const update = vi.spyOn(api.characters, 'update').mockResolvedValue(cloned);
    open(true, cloned);
    screen.getByRole('slider', { name: 'Speed' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    await press('Save changes');
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update).toHaveBeenCalledWith('bob', { voice: { ...cloned.voice, speed: 1.05 } });
  });

  it('offers nothing but an upload', () => {
    open();
    screen.getByRole('button', { name: 'Upload a voice sample' });
    expect(screen.queryByRole('radio', { name: /record|ready/i })).toBeNull();
  });

  it('warns before the saved sample is deleted, and can keep it', async () => {
    const update = vi.spyOn(api.characters, 'update');
    open(true, cloned);
    await press('Replace');
    screen.getByText('Saving deletes the voice sample this character has now.');
    await press('Keep the old one');
    await press('Save changes');
    expect(update).not.toHaveBeenCalled();
  });

  it('deletes a recording that was uploaded but never saved', async () => {
    const { unmount } = open();
    await upload();
    await screen.findByRole('checkbox');
    expect(api.assets.remove).not.toHaveBeenCalled();
    unmount();
    expect(vi.mocked(api.assets.remove).mock.calls).toEqual([['voice']]);
  });

  it('deletes a recording when it is replaced', async () => {
    open();
    await upload();
    await userEvent.click(await screen.findByRole('button', { name: 'Replace' }));
    expect(vi.mocked(api.assets.remove).mock.calls).toEqual([['voice']]);
  });

  it('deletes a recording whose upload finishes after the form was closed', async () => {
    let finish: (sample: Asset) => void = () => {};
    vi.mocked(api.assets.upload).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { unmount } = open();
    await upload();
    unmount();
    finish(asset('late'));
    await waitFor(() => expect(api.assets.remove).toHaveBeenCalledWith('late'));
  });

  it('keeps a saved recording', async () => {
    const update = vi
      .spyOn(api.characters, 'update')
      .mockResolvedValue({ ...cloned, voice: null, voiceSampleAssetId: 'voice' });
    const { unmount } = open(false, cloned);
    await userEvent.click(screen.getByRole('button', { name: 'Replace' }));
    await upload();
    await userEvent.click(await screen.findByRole('checkbox'));
    await press('Save changes');
    await screen.findByRole('heading', { name: 'Bob is updated' });
    expect(update).toHaveBeenCalledWith('bob', { voice: null, voiceSampleAssetId: 'voice' });
    unmount();
    expect(api.assets.remove).not.toHaveBeenCalled();
  });
});

it('tells working voices from ones that would stop a render', () => {
  const voice = { providerId: 'p', voiceId: 'v', label: '', speed: 1 };
  const provider = { id: 'p', name: 'Fish Audio', enabled: true } as ProviderConfig;
  const state = (sample: string | null, providers?: ProviderConfig[]) =>
    voiceInfo({ voice, voiceSampleAssetId: sample }, providers);
  expect(state(null, [provider]).state).toBe('ready');
  expect(state(null, undefined).state).toBe('ready');
  expect(state(null, [{ ...provider, enabled: false }])).toEqual({
    state: 'off',
    text: 'Fish Audio is turned off',
  });
  expect(state('sample', []).state).toBe('sample');
  expect(state(null, []).state).toBe('none');
});
