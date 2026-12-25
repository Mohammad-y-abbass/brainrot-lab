import { RadioGroup, Slider as RadixSlider, Switch as RadixSwitch } from 'radix-ui';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { cn } from '@/lib/cn';

interface SwitchRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function SwitchRow({ label, hint, checked, onChange, disabled }: SwitchRowProps) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-4 py-1.5">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block cursor-pointer font-semibold text-sm">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="text-ink-faint text-sm">
            {hint}
          </p>
        )}
      </div>
      <RadixSwitch.Root
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-describedby={hint && `${id}-hint`}
        className="hit h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-accent disabled:opacity-50"
      >
        <RadixSwitch.Thumb className="block size-[1.125rem] translate-x-[3px] rounded-full bg-canvas transition-transform data-[state=checked]:translate-x-[1.1875rem]" />
      </RadixSwitch.Root>
    </div>
  );
}

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Turns the number into what the person reads, such as "18%". */
  format: (value: number) => string;
  /** Called when the person lets go. */
  onCommit: (value: number) => void;
  /** Called on every movement, for live previews. */
  onChange?: (value: number) => void;
  hint?: string;
}

export function SliderField({
  label,
  value,
  min,
  max,
  step,
  format,
  onCommit,
  onChange,
  hint,
}: SliderFieldProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span id={id} className="font-semibold text-sm">
          {label}
        </span>
        <output className="text-ink-soft text-sm tabular-nums">{format(draft)}</output>
      </div>
      <RadixSlider.Root
        value={[draft]}
        min={min}
        max={max}
        step={step}
        onValueChange={([next = min]) => {
          setDraft(next);
          onChange?.(next);
        }}
        onValueCommit={([next = min]) => onCommit(next)}
        className="relative flex h-9 touch-none select-none items-center touch:h-11"
      >
        <RadixSlider.Track className="relative h-1 grow rounded-full bg-raised">
          <RadixSlider.Range className="absolute h-full rounded-full bg-accent" />
        </RadixSlider.Track>
        <RadixSlider.Thumb
          aria-labelledby={id}
          aria-valuetext={format(draft)}
          className="hit block size-4 cursor-grab rounded-full bg-ink active:cursor-grabbing"
        />
      </RadixSlider.Root>
      {hint && <p className="text-ink-faint text-sm">{hint}</p>}
    </div>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode; disabled?: boolean }[];
  onChange: (value: T) => void;
  hideLabel?: boolean;
  className?: string;
}

/** One choice from a few short options, all visible at once. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
  className,
}: SegmentedProps<T>) {
  const id = useId();
  return (
    <div className={className}>
      <span id={id} className={cn('mb-1.5 block font-semibold text-sm', hideLabel && 'sr-only')}>
        {label}
      </span>
      <RadioGroup.Root
        aria-labelledby={id}
        value={value}
        onValueChange={(next) => onChange(next as T)}
        orientation="horizontal"
        className="flex rounded-[10px] bg-sunken p-0.5"
      >
        {options.map((option) => (
          <RadioGroup.Item
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            className="flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 font-medium text-ink-soft text-sm transition-colors hover:text-ink disabled:opacity-45 data-[state=checked]:bg-raised data-[state=checked]:font-semibold data-[state=checked]:text-ink touch:h-10"
          >
            {option.label}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}
