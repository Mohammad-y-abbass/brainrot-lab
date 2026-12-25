import type { Character, ProviderConfig } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { queries } from '@/lib/queries';

/**
 * ready: can speak. off: has a voice, but its service is turned off, which stops a render.
 * sample: still has to be cloned. none: needs a voice sample before a render.
 */
export type VoiceState = 'ready' | 'off' | 'sample' | 'none';

export interface VoiceInfo {
  state: VoiceState;
  text: string;
}

export function voiceInfo(
  { voice, voiceSampleAssetId }: Pick<Character, 'voice' | 'voiceSampleAssetId'>,
  /** Undefined while loading. Voices count as working until the list says otherwise. */
  providers: readonly ProviderConfig[] | undefined,
): VoiceInfo {
  const provider = providers?.find((entry) => entry.id === voice?.providerId);
  if (voice && provider && !provider.enabled) {
    return { state: 'off', text: `${provider.name} is turned off` };
  }
  // A voice whose service was removed is gone. The server starts over from the sample.
  if (voice && (provider || !providers)) return { state: 'ready', text: 'Voice ready' };
  if (voiceSampleAssetId) return { state: 'sample', text: 'Sample saved, not cloned' };
  return { state: 'none', text: voice ? 'Voice service removed' : 'No voice sample yet' };
}

export function useVoiceInfo() {
  const { data: providers } = useQuery(queries.providers());
  return useCallback(
    (character: Pick<Character, 'voice' | 'voiceSampleAssetId'>) => voiceInfo(character, providers),
    [providers],
  );
}
