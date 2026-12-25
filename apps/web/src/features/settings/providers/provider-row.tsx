import type { ProviderConfig, ProviderType } from '@brainrot-lab/shared';
import { useMutation } from '@tanstack/react-query';
import { Ellipsis, Pencil, Power, Star, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import { Menu, MenuDivider, MenuItem } from '@/components/ui/menu';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { ModelPicker } from './model-picker';
import { TestResult } from './test-result';
import { useProviderActions } from './use-provider-actions';

interface ProviderRowProps {
  provider: ProviderConfig;
  /** Undefined when this version of the server no longer knows the type. */
  type: ProviderType | undefined;
  isDefault: boolean;
  onUse: () => void;
  onEdit: () => void;
}

export function ProviderRow({ provider, type, isDefault, onUse, onEdit }: ProviderRowProps) {
  const { update, remove } = useProviderActions();
  const test = useMutation({ mutationFn: () => api.providers.test(provider.id) });
  const { id, name, enabled, keyHint } = provider;
  const detail = [
    type && type.name !== name && type.name,
    keyHint ? `Key ends in ${keyHint}` : !provider.hasKey && 'No key saved',
  ].filter(Boolean);

  return (
    <li className="py-3.5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2">
            <span className={cn('font-semibold', !enabled && 'text-ink-faint')}>{name}</span>
            {isDefault && enabled && <DefaultTag />}
            {!enabled && <span className="text-ink-faint text-sm">Off</span>}
          </p>
          <p className="truncate text-ink-soft text-sm">{detail.join(', ')}</p>
        </div>
        <Button
          size="sm"
          loading={test.isPending}
          disabled={!enabled}
          onClick={() => test.mutate()}
        >
          Test
        </Button>
        <Menu
          trigger={
            <IconButton label={`Actions for ${name}`}>
              <Ellipsis aria-hidden />
            </IconButton>
          }
        >
          <MenuItem icon={<Pencil aria-hidden />} disabled={!type} onSelect={onEdit}>
            Edit
          </MenuItem>
          <MenuItem icon={<Star aria-hidden />} disabled={isDefault || !enabled} onSelect={onUse}>
            Use by default
          </MenuItem>
          <MenuItem
            icon={<Power aria-hidden />}
            onSelect={() => update.mutate({ id, patch: { enabled: !enabled } })}
          >
            {enabled ? 'Turn off' : 'Turn on'}
          </MenuItem>
          <MenuDivider />
          <MenuItem icon={<Trash2 aria-hidden />} danger onSelect={() => remove(provider)}>
            Remove
          </MenuItem>
        </Menu>
      </div>
      {type && provider.hasKey && enabled && (
        <div className="mt-2.5 flex items-center gap-2.5">
          <span aria-hidden className="text-ink-soft text-sm">
            Model
          </span>
          <ModelPicker provider={provider} />
        </div>
      )}
      <TestResult result={test.data} error={test.error} className="mt-2" />
    </li>
  );
}

function DefaultTag(): ReactNode {
  return (
    <span className="rounded bg-raised px-1.5 py-px font-medium text-ink-soft text-xs">
      Default
    </span>
  );
}
