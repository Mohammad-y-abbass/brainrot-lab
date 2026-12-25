import type { ProviderConfig, ProviderInput, ProviderType } from '@brainrot-lab/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { ApiError, api, errorMessage } from '@/lib/api';
import { queries } from '@/lib/queries';
import { TestResult } from './test-result';
import { useProviderActions } from './use-provider-actions';

export interface ProviderTarget {
  type: ProviderType;
  /** Missing while adding a new one. */
  provider?: ProviderConfig;
}

function modelHint(isSaved: boolean, hasModel: boolean): string | undefined {
  if (!isSaved) return 'Save first to choose from the models you have access to.';
  return hasModel ? undefined : 'Choose a model, then save again.';
}

interface ProviderDialogProps {
  target: ProviderTarget | null;
  onClose: () => void;
  onCreated: (provider: ProviderConfig) => void;
}

export function ProviderDialog({ target, onClose, onCreated }: ProviderDialogProps) {
  if (!target) return null;
  return (
    <ProviderForm
      key={target.provider?.id ?? target.type.type}
      {...target}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}

function ProviderForm({
  type,
  provider,
  onClose,
  onCreated,
}: ProviderTarget & Omit<ProviderDialogProps, 'target'>) {
  // Saving a new provider keeps the dialog open, because its models can only be listed afterwards.
  const [saved, setSaved] = useState(provider);
  const [name, setName] = useState(provider?.name ?? type.name);
  const [model, setModel] = useState(provider?.model ?? type.defaultModel ?? '');
  const [apiKey, setApiKey] = useState('');
  const { refresh } = useProviderActions();

  const submit = useMutation({
    mutationFn: async () => {
      const input: ProviderInput = {
        kind: type.kind,
        type: type.type,
        name: name.trim() || type.name,
        model: model.trim() || null,
        enabled: saved?.enabled ?? true,
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      };
      const config = saved
        ? await api.providers.update(saved.id, input)
        : await api.providers.create(input);
      if (!saved) onCreated(config);
      setSaved(config);
      setApiKey('');
      await refresh(config.id);
      return api.providers.test(config.id);
    },
  });

  const listed = useQuery({
    ...queries.models(saved?.id ?? ''),
    enabled: saved !== undefined,
  });
  const fields = submit.error instanceof ApiError ? submit.error.fields : {};
  const works = submit.data?.ok === true;
  const keyMissing = !saved?.hasKey && !apiKey.trim();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit.mutate();
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={provider ? `Edit ${provider.name}` : `Connect ${type.name}`}
      description={type.description}
      footer={
        <>
          {works && (
            <Button variant="ghost" onClick={onClose}>
              Done
            </Button>
          )}
          <Button
            variant="primary"
            type="submit"
            form="provider-form"
            loading={submit.isPending}
            disabled={keyMissing}
          >
            Save and test
          </Button>
        </>
      }
    >
      <form id="provider-form" onSubmit={onSubmit} className="flex flex-col gap-5">
        <a
          href={type.setupUrl}
          target="_blank"
          rel="noreferrer"
          className="hit inline-flex items-center gap-1.5 self-start font-semibold underline"
        >
          Get a key from {type.name}
          <ExternalLink aria-hidden className="size-4" />
        </a>
        <Field
          label="API key"
          hint={
            saved?.hasKey
              ? `A key ending in ${saved.keyHint ?? '····'} is saved. Type a new one to replace it.`
              : 'Stored on your server and never shown again.'
          }
          error={fields.apiKey}
        >
          <Input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            placeholder={saved?.hasKey ? 'Leave empty to keep the saved key' : ''}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </Field>
        <Field
          label="Model"
          hint={modelHint(saved !== undefined, model.trim() !== '')}
          error={fields.model}
        >
          <Combobox
            value={model}
            onChange={setModel}
            placeholder={type.defaultModel ?? 'Choose or type a model'}
            options={(listed.data ?? []).map((entry) => ({ value: entry.id, label: entry.name }))}
            status={
              !saved
                ? undefined
                : listed.isFetching
                  ? 'Loading models'
                  : listed.error
                    ? `${errorMessage(listed.error)} You can still type a model name.`
                    : undefined
            }
          />
        </Field>
        <Field label="Name" hint="How it shows up in Brainrot Lab." error={fields.name}>
          <Input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
        </Field>
        {submit.error && Object.keys(fields).length === 0 && (
          <Notice tone="danger">{errorMessage(submit.error)}</Notice>
        )}
        <TestResult result={submit.data} error={null} />
      </form>
    </Dialog>
  );
}
