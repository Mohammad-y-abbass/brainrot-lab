import type { ProviderConfig } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice, Spinner } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { errorMessage } from '@/lib/api';
import { queries } from '@/lib/queries';
import { useProviderActions } from './use-provider-actions';

/** Shows which model a provider uses, and switches it on the spot. */
export function ModelPicker({ provider }: { provider: ProviderConfig }) {
  const [open, setOpen] = useState(false);
  const { update } = useProviderActions();
  const pick = (model: string) => {
    setOpen(false);
    if (model !== provider.model) update.mutate({ id: provider.id, patch: { model } });
  };
  return (
    <>
      <Button
        size="sm"
        className="max-w-full"
        loading={update.isPending}
        aria-label={`Model for ${provider.name}: ${provider.model ?? 'none chosen'}`}
        onClick={() => setOpen(true)}
      >
        <span className="truncate">{provider.model ?? 'Choose a model'}</span>
        <ChevronDown aria-hidden />
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={`Models from ${provider.name}`}>
        <ModelList provider={provider} onPick={pick} />
      </Dialog>
    </>
  );
}

interface ModelListProps {
  provider: ProviderConfig;
  onPick: (model: string) => void;
}

function ModelList({ provider, onPick }: ModelListProps) {
  const { data: models = [], error, isPending } = useQuery(queries.models(provider.id));
  const [search, setSearch] = useState('');
  const typed = search.trim();
  const shown = models.filter(({ id, name }) =>
    `${name} ${id}`.toLowerCase().includes(typed.toLowerCase()),
  );
  // Services sometimes accept models that they don't list.
  const isUnlisted = typed !== '' && !models.some(({ id }) => id === typed);

  return (
    <div className="flex flex-col gap-3">
      <Input
        type="search"
        aria-label="Search models"
        placeholder="Search, or type a model name"
        autoComplete="off"
        spellCheck={false}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {isPending && <Spinner label="Loading models" />}
      {error && (
        <Notice tone="danger">{errorMessage(error)} You can still type the name of a model.</Notice>
      )}
      <ul className="divide-y">
        {shown.map(({ id, name }) => (
          <li key={id}>
            <ModelButton
              name={name}
              id={id}
              selected={id === provider.model}
              onClick={() => onPick(id)}
            />
          </li>
        ))}
        {isUnlisted && (
          <li>
            <ModelButton name={`Use “${typed}”`} selected={false} onClick={() => onPick(typed)} />
          </li>
        )}
      </ul>
    </div>
  );
}

interface ModelButtonProps {
  name: string;
  id?: string;
  selected: boolean;
  onClick: () => void;
}

function ModelButton({ name, id, selected, onClick }: ModelButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className="group flex min-h-12 w-full items-center gap-3 py-2 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block break-words font-semibold group-hover:underline">{name}</span>
        {id && id !== name && <span className="block break-all text-ink-faint text-sm">{id}</span>}
      </span>
      {selected && <Check aria-hidden className="size-5 shrink-0" />}
    </button>
  );
}
