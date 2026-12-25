import type { ProviderType } from '@brainrot-lab/shared';
import { ChevronRight } from 'lucide-react';

interface ProviderCatalogProps {
  types: readonly ProviderType[];
  onPick: (type: ProviderType) => void;
}

/** Everything that can be connected. */
export function ProviderCatalog({ types, onPick }: ProviderCatalogProps) {
  return (
    <ul className="divide-y border-y">
      {types.map((type) => (
        <li key={type.type}>
          <button
            type="button"
            onClick={() => onPick(type)}
            className="group flex min-h-14 w-full items-center gap-4 py-2.5 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold group-hover:underline">{type.name}</span>
              <span className="block text-ink-soft text-sm">{type.description}</span>
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-faint" />
          </button>
        </li>
      ))}
    </ul>
  );
}
