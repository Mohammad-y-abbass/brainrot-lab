import { Check } from 'lucide-react';
import { type KeyboardEvent, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { Input, useFieldProps } from './field';

export interface ComboboxOption {
  value: string;
  label: string;
}

interface ComboboxProps {
  value: string;
  options: readonly ComboboxOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  /** Shown under the list, such as "Loading models". */
  status?: string;
  onOpen?: () => void;
}

const MAX_SHOWN = 100;

/** A text field with suggestions. Anything typed is accepted, listed or not. */
export function Combobox({ value, options, onChange, placeholder, status, onOpen }: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [active, setActive] = useState(-1);
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);

  const shown = useMemo(() => {
    const needle = filter.toLowerCase();
    return options
      .filter((option) => `${option.label} ${option.value}`.toLowerCase().includes(needle))
      .slice(0, MAX_SHOWN);
  }, [options, filter]);

  const show = () => {
    if (open) return;
    setFilter('');
    setActive(-1);
    setOpen(true);
    onOpen?.();
  };
  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  const move = (step: number) => {
    if (!open) return show();
    const next = Math.max(0, Math.min(shown.length - 1, active + step));
    setActive(next);
    list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      const option = shown[active];
      if (option) pick(option.value);
      else setOpen(false);
    } else if (event.key === 'Escape' && open) {
      setOpen(false);
    }
  };

  const expanded = open && (shown.length > 0 || Boolean(status));
  return (
    <div className="relative">
      <Input
        {...useFieldProps()}
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        value={value}
        placeholder={placeholder}
        onClick={show}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          show();
          setFilter(event.target.value);
          setActive(-1);
          onChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      {expanded && (
        <div className="absolute inset-x-0 top-full z-10 mt-1.5 overflow-hidden rounded-xl bg-surface shadow-pop">
          <div ref={list} id={listId} role="listbox" className="max-h-56 overflow-y-auto p-1.5">
            {shown.map((option, index) => (
              <div
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                tabIndex={-1}
                aria-selected={option.value === value}
                className={cn(
                  'flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1 hover:bg-sunken touch:min-h-11',
                  index === active && 'bg-sunken',
                )}
                onPointerDown={(event) => event.preventDefault()}
                onPointerUp={() => pick(option.value)}
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.value === value && <Check aria-hidden className="size-4 shrink-0" />}
              </div>
            ))}
          </div>
          {status && <p className="border-t px-4 py-2.5 text-ink-faint text-sm">{status}</p>}
        </div>
      )}
    </div>
  );
}
