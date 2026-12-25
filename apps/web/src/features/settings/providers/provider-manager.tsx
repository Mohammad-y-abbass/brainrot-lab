import type { ProviderConfig, ProviderKind, ProviderType } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { LoadError, Skeleton } from '@/components/ui/feedback';
import { queries } from '@/lib/queries';
import { SettingsSection } from '../section';
import { useSettings } from '../use-settings';
import { ClonedVoices } from './cloned-voices';
import { KIND_COPY } from './kinds';
import { ProviderCatalog } from './provider-catalog';
import { ProviderDialog, type ProviderTarget } from './provider-dialog';
import { ProviderRow } from './provider-row';

export function ProviderManager({ kind }: { kind: ProviderKind }) {
  const copy = KIND_COPY[kind];
  const types = useQuery(queries.providerTypes());
  const providers = useQuery(queries.providers());
  const { settings, save } = useSettings();
  const [params, setParams] = useSearchParams();
  const [browsing, setBrowsing] = useState(false);
  const [editing, setEditing] = useState<ProviderTarget | null>(null);

  const catalog = types.data?.filter((type) => type.kind === kind) ?? [];
  const mine = providers.data?.filter((provider) => provider.kind === kind) ?? [];
  const defaultId = settings?.[copy.defaultKey] ?? null;
  const setDefault = (id: string | null) => save({ [copy.defaultKey]: id });

  // The setup guide links straight to one type with ?add=.
  const linked = catalog.find((type) => type.type === params.get('add'));
  const target = editing ?? (linked ? { type: linked } : null);
  const closeEditor = () => {
    setEditing(null);
    if (params.has('add')) setParams({}, { replace: true });
  };
  const add = (type: ProviderType) => {
    setBrowsing(false);
    setEditing({ type });
  };
  const edit = (provider: ProviderConfig) => {
    const type = catalog.find((entry) => entry.type === provider.type);
    if (type) setEditing({ type, provider });
  };

  const error = types.error ?? providers.error;
  const loaded = types.data && providers.data;
  const voiceServices = mine.filter((provider) => kind === 'tts' && provider.enabled);

  return (
    <SettingsSection title={copy.title} intro={copy.intro}>
      {error && !loaded && (
        <LoadError
          what="this list"
          error={error}
          onRetry={() => {
            void types.refetch();
            void providers.refetch();
          }}
        />
      )}
      {!loaded && !error && <Skeleton className="h-40" />}
      {loaded && mine.length > 0 && (
        <ul className="divide-y border-y">
          {mine.map((provider) => (
            <ProviderRow
              key={provider.id}
              provider={provider}
              type={catalog.find((type) => type.type === provider.type)}
              isDefault={provider.id === defaultId}
              onUse={() => setDefault(provider.id)}
              onEdit={() => edit(provider)}
            />
          ))}
        </ul>
      )}
      {loaded && mine.length > 0 && (
        <Button className="self-start" onClick={() => setBrowsing(true)}>
          <Plus aria-hidden /> {copy.add}
        </Button>
      )}
      {loaded && mine.length === 0 && (
        <>
          <p>{copy.empty}</p>
          <ProviderCatalog types={catalog} onPick={add} />
        </>
      )}
      {voiceServices.map((provider) => (
        <ClonedVoices key={provider.id} provider={provider} />
      ))}
      <Dialog open={browsing} onOpenChange={setBrowsing} title={copy.add}>
        <ProviderCatalog types={catalog} onPick={add} />
      </Dialog>
      <ProviderDialog
        target={target}
        onClose={closeEditor}
        onCreated={(provider) => {
          if (defaultId === null) setDefault(provider.id);
        }}
      />
    </SettingsSection>
  );
}
