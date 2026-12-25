import { useEffect, useId, useState } from 'react';
import { cn } from '@/lib/cn';
import { Input } from './field';

const HEX = /^#[0-9a-f]{6}$/i;

interface ColorFieldProps {
  label: string;
  value: string;
  swatches: readonly string[];
  onChange: (value: string) => void;
}

export function ColorField({ label, value, swatches, onChange }: ColorFieldProps) {
  const id = useId();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commitText = () => {
    const next = text.startsWith('#') ? text : `#${text}`;
    if (HEX.test(next)) onChange(next.toUpperCase());
    else setText(value);
  };
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold text-sm">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {swatches.map((swatch) => (
          <button
            key={swatch}
            type="button"
            aria-label={`Use ${swatch}`}
            aria-pressed={swatch.toLowerCase() === value.toLowerCase()}
            onClick={() => onChange(swatch)}
            style={{ background: swatch }}
            className={cn(
              'hit size-7 rounded-full border border-ink/20 touch:m-1.5',
              swatch.toLowerCase() === value.toLowerCase() &&
                'outline-2 outline-ink outline-offset-2',
            )}
          />
        ))}
        <span className="flex items-center gap-2">
          <input
            type="color"
            aria-label={`${label}: pick any colour`}
            value={value.toLowerCase()}
            onChange={(event) => onChange(event.target.value.toUpperCase())}
            className="h-10 w-11 cursor-pointer rounded-[10px] border border-line bg-surface p-1 touch:h-11"
          />
          <Input
            id={id}
            aria-label={`${label}: colour code`}
            value={text}
            maxLength={7}
            spellCheck={false}
            onChange={(event) => setText(event.target.value)}
            onBlur={commitText}
            onKeyDown={(event) => event.key === 'Enter' && commitText()}
            className="w-26 tabular-nums"
          />
        </span>
      </div>
    </fieldset>
  );
}
