import type { ProviderConfig, VoiceInfo } from '@brainrot-lab/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { IconButton } from '@/components/ui/button';
import { confirm } from '@/components/ui/confirm';
import { Notice } from '@/components/ui/feedback';
import { api, errorMessage } from '@/lib/api';
import { queries } from '@/lib/queries';
import { PlayButton } from '../../library/play-button';

export function ClonedVoices({ provider }: { provider: ProviderConfig }) {
  const client = useQueryClient();
  const { data: voices, error } = useQuery(queries.voices(provider.id));
  const cloned = voices?.filter((voice) => voice.cloned) ?? [];
  const removal = useMutation({
    mutationFn: (voiceId: string) => api.providers.removeVoice(provider.id, voiceId),
    onSuccess: () => client.invalidateQueries({ queryKey: queries.voices(provider.id).queryKey }),
    onError: (failure) =>
      toast.error('Couldn’t delete the voice', { description: errorMessage(failure) }),
  });
  const remove = async (voice: VoiceInfo) => {
    const ok = await confirm({
      title: `Delete the voice ${voice.name}?`,
      body: `It is also deleted at ${provider.name}. Characters using it need their sample cloned again.`,
      action: 'Delete voice',
      danger: true,
    });
    if (ok) removal.mutate(voice.id);
  };

  if (!error && cloned.length === 0) return null;
  return (
    <section className="border-t pt-6">
      <h3 className="font-semibold text-lg">Voices at {provider.name}</h3>
      <p className="text-ink-soft text-sm">
        Made from your characters’ voice samples. Add or change them in the library.
      </p>
      {error && (
        <Notice tone="danger" className="mt-4">
          {errorMessage(error)}
        </Notice>
      )}
      {cloned.length > 0 && (
        <ul className="mt-4 divide-y border-y">
          {cloned.map((voice) => (
            <li key={voice.id} className="flex items-center gap-2 py-2">
              <PlayButton
                id={`voice-${voice.id}`}
                name={voice.name}
                url={
                  voice.previewUrl ??
                  (() =>
                    api.speak({
                      providerId: provider.id,
                      voiceId: voice.id,
                      text: `Hi, this is ${voice.name}.`,
                    }))
                }
              />
              <span className="min-w-0 flex-1 truncate font-semibold">{voice.name}</span>
              <IconButton label={`Delete ${voice.name}`} onClick={() => remove(voice)}>
                <Trash2 aria-hidden />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
